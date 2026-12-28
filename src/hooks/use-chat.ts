import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { changeChat, inboxChat } from "@/lib/chat.functions";
import { useSocial } from "./use-social";

export function useChat(interval = false) {
  const social = useSocial();
  const { userId, tr } = social;
  const local = social.state.error?.message === "unavailable";
  const load = useServerFn(inboxChat);
  const write = useServerFn(changeChat);
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: ["chat", userId, "inbox"],
    enabled: !!userId && local,
    retry: 1,
    staleTime: 5000,
    gcTime: 0,
    refetchInterval: interval ? 12000 : false,
    queryFn: async () => {
      const first = await load({ data: { offset: 0 } });
      let next = first.next;
      while (next !== null) {
        const page = await load({ data: { offset: next } });
        first.rooms.push(...page.rooms);
        next = page.next;
      }
      first.rooms = Array.from(new Map(first.rooms.map((r) => [r.id, r])).values()).sort((a, b) =>
        (b.changed ?? "").localeCompare(a.changed ?? ""),
      );
      return first;
    },
  });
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
      Promise.all(
        (v.action === "block"
          ? [
              "blocks",
              "post-likers",
              "people",
              "suggested",
              "mention-options",
              "follows",
              "counts",
              "requests",
              "profile",
              "chat",
              "reviews",
              "text-posts",
              "activity",
              "post-images",
            ]
          : ["chat"]
        ).map((k) => qc.invalidateQueries({ queryKey: [k] })),
      ),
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
    state: local ? state : social.state,
    send,
    busy: local ? change.isPending : social.busy,
    tr,
    userId,
    local,
    reason: tr ? "Sohbetler yüklenemedi." : "Could not load chats.",
  };
}
