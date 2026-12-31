import { useExclusions } from "@/hooks/use-exclusions";
import { useServerFn } from "@tanstack/react-start";
import { getTextActivity, notificationState } from "@/lib/text-posts.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useMe, usePendingRequests } from "./use-me";
import { useLibrary } from "./use-library";
import { activity } from "@/lib/activity";
import { archiveFor, emptyArchive, mergeArchive, type Change } from "@/lib/notification-archive";

export function useActivity(enabled: boolean, poll = false) {
  const { profile, userId } = useMe();
  const { prefs } = useLibrary();
  const requests = usePendingRequests();
  const blocked = useExclusions(userId);
  const qc = useQueryClient();
  const sync = useServerFn(notificationState);
  const [offline, setOffline] = useState(false);
  const fetchEvents = useServerFn(getTextActivity);
  const [failed, setFailed] = useState(false);
  const archive = useQuery({
    queryKey: ["archive", userId],
    queryFn: () => archiveFor(userId!),
    enabled: !!userId,
    retry: false,
    staleTime: 30000,
  });
  const result = useQuery({
    queryKey: ["activity", userId, profile?.username, prefs.requested],
    queryFn: async () => {
      const [events, posts, remote] = await Promise.all([
        activity(userId!, profile!.username, prefs.requested),
        fetchEvents().catch(() => null),
        sync({ data: undefined }).catch(() => null),
      ]);
      setOffline(!remote || !posts);
      const incoming = [...events, ...(posts ?? [])];
      await save({ incoming, legacy: prefs.readEvents, ...(remote ? { remote } : {}) });
      return incoming;
    },
    enabled: enabled && !!userId && !!profile,
    refetchInterval: poll ? 90000 : false,
    staleTime: 45000,
    retry: 1,
  });
  useEffect(() => {
    if (!userId || !poll || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("alerts:" + userId);
    channel.onmessage = () => void qc.invalidateQueries({ queryKey: ["archive", userId] });
    return () => channel.close();
  }, [qc, userId, poll]);
  async function save(change: Change) {
    if (!userId) return;
    const key = ["archive", userId];
    if (!("incoming" in change)) {
      const read = "read" in change ? change.read : [],
        removed = "remove" in change ? [change.remove] : [];
      void (async () => {
        try {
          for (let i = 0; i < Math.max(read.length, 1); i += 30)
            await sync({ data: { read: read.slice(i, i + 30), removed } });
        } catch {
          setOffline(true);
        }
      })();
    }
    try {
      const next = await archiveFor(userId, change);
      qc.setQueryData(key, next);
      setFailed(false);
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("alerts:" + userId);
        channel.postMessage("refresh");
        channel.close();
      }
    } catch {
      setFailed(true);
      qc.setQueryData(
        key,
        mergeArchive(qc.getQueryData<typeof emptyArchive>(key) ?? emptyArchive, change),
      );
    }
  }
  const pending = requests.data?.map(({ createdAt, profile: p }) => ({
    id: "request:" + p.user_id + ":" + createdAt,
    kind: "request" as const,
    created: createdAt,
    actor: { id: p.user_id, name: p.display_name, username: p.username, photo: p.avatar_url },
    review: null,
    post: null,
    read: false,
  }));
  const stored = archive.data ?? emptyArchive;
  const items = [
    ...stored.items.filter((n) => n.kind !== "request" || !pending),
    ...(pending ?? [])
      .filter((n) => !stored.removed.includes(n.id))
      .map((n) => ({
        ...n,
        read: stored.items.find((r) => r.id === n.id)?.read ?? prefs.readEvents.includes(n.id),
      })),
  ]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .filter(
      (n) =>
        !blocked.includes(n.actor.id) &&
        !prefs.muted.includes(n.actor.id) &&
        !prefs.disabledEvents.includes(n.kind),
    );
  return {
    items,
    result,
    offline,
    failed: failed || archive.isError,
    loading: archive.isPending,
    mark: (id?: string) => save({ read: id ? [id] : items.map((n) => n.id) }),
    remove: (id: string) => save({ remove: id }),
  };
}
