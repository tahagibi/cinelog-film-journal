import { refreshAccess } from "@/lib/access-cache";
import { useCallback, useEffect, useMemo } from "react";
import { useMutation, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { changeChat, inboxChat } from "@/lib/chat.functions";
import { useSocial } from "./use-social";

export function useChat(interval = false, inMessages = false) {
  const social = useSocial();
  const { userId, tr } = social;
  const local = social.state.error?.message === "unavailable";
  const load = useServerFn(inboxChat);
  const write = useServerFn(changeChat);
  const qc = useQueryClient();
  const inbox = useInfiniteQuery({
    queryKey: ["chat", userId, "inbox"],
    enabled: !!userId && local,
    retry: 1,
    staleTime: 5000,
    gcTime: 0,
    // Broadcast invalidation remains immediate. Poll only as a fallback.
    refetchInterval: interval ? (inMessages ? 12000 : 60000) : false,
    refetchIntervalInBackground: false,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => load({ data: { offset: pageParam } }),
    getNextPageParam: (page) => page.next ?? undefined,
  });
  const data = useMemo(() => {
    const pages = inbox.data?.pages;
    if (!pages?.[0]) return undefined;
    const rooms = new Map<string, (typeof pages)[number]["rooms"][number]>();
    for (const page of pages)
      for (const room of page.rooms) if (!rooms.has(room.id)) rooms.set(room.id, room);
    return {
      ...pages[0],
      rooms: [...rooms.values()].sort((a, b) => (b.changed ?? "").localeCompare(a.changed ?? "")),
    };
  }, [inbox.data]);
  // The first page should render without waiting for the badge on larger accounts.
  const multiPage = !!inbox.data?.pages[0]?.next;
  const count = useQuery({
    queryKey: ["chat", userId, "unread-count"],
    enabled: interval && local && !!userId && multiPage,
    queryFn: async () => (await import("@/lib/chat.functions")).countChat(),
    staleTime: 5000,
    retry: 1,
    refetchInterval: interval ? (inMessages ? 12000 : 60000) : false,
    gcTime: 0,
  });
  const { fetchNextPage } = inbox;
  const loadRooms = useCallback(
    () => void fetchNextPage({ cancelRefetch: false }),
    [fetchNextPage],
  );
  const state = { ...inbox, data };
  // Only the mounted inbox acknowledges delivery. A server write alone is not delivery.
  useEffect(() => {
    if (!interval || !local || !state.data) return;
    const rooms = state.data.rooms;
    const timer = setTimeout(() => {
      for (const r of rooms)
        if (r.deliveryThrough)
          void write({
            data: { action: "delivered", room: r.id, through: r.deliveryThrough },
          }).catch(() => undefined);
    }, 750);
    return () => clearTimeout(timer);
  }, [interval, local, state.data, state.dataUpdatedAt, write]);
  const change = useMutation({
    mutationFn: ({ action, payload }: { action: string; payload: object }) =>
      write({ data: { ...payload, action } }),
    onSuccess: (_, v) =>
      v.action === "block"
        ? refreshAccess(qc, "block")
        : qc.invalidateQueries({ queryKey: ["chat"] }),
    onError: () =>
      toast.error(
        tr
          ? "İşlem tamamlanamadı. İzinleri kontrol et veya tekrar dene."
          : "Could not complete the action. Check permissions or retry.",
      ),
    gcTime: 0,
  });
  function send(action: string, payload: object, done?: (id: string) => void) {
    if (!local) {
      social.send(action, payload, (result) => {
        const id =
          typeof result === "string"
            ? result
            : result && typeof result === "object" && "id" in result
              ? result.id
              : "";
        done?.(typeof id === "string" ? id : "");
      });
      return;
    }
    if (!change.isPending) change.mutate({ action, payload }, { onSuccess: (id) => done?.(id) });
  }
  return {
    moreRooms: local && inbox.hasNextPage,
    loadingRooms: inbox.isFetching,
    loadRooms,
    unreadTotal: local && multiPage ? count.data : undefined,
    state: local ? state : social.state,
    send,
    busy: local ? change.isPending : social.busy,
    tr,
    userId,
    local,
    reason: tr ? "Sohbetler yüklenemedi." : "Could not load chats.",
  };
}
