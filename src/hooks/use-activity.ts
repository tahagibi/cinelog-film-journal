import { useQuery } from "@tanstack/react-query";
import { useMe } from "./use-me";
import { useLibrary } from "./use-library";
import { activity } from "@/lib/activity";
export function useActivity(enabled: boolean, poll = false) {
  const { profile, userId } = useMe();
  const { prefs, update } = useLibrary();
  const result = useQuery({
    queryKey: ["activity", userId, profile?.username, prefs.requested],
    queryFn: () => activity(userId!, profile!.username, prefs.requested),
    enabled: enabled && !!userId && !!profile,
    refetchInterval: poll ? 90000 : false,
    staleTime: 45000,
    retry: 1,
  });
  const items = (result.data ?? [])
    .filter((r) => !prefs.muted.includes(r.actor.id) && !prefs.disabledEvents.includes(r.kind))
    .map((r) => ({ ...r, read: prefs.readEvents.includes(r.id) }));
  function mark(id?: string) {
    update({
      readEvents: [
        ...new Set([...(id ? [id] : items.map((i) => i.id)), ...prefs.readEvents]),
      ].slice(0, 400),
    });
  }
  return { items, mark, result };
}
