import { watchedIndex } from "@/lib/watched-index";
import { useQuery } from "@tanstack/react-query";
import { useMe } from "./use-me";
import { useLibrary } from "./use-library";
import { watchedHistory } from "@/lib/api";
export function useSeen() {
  const { userId } = useMe();
  const { prefs } = useLibrary();
  const history = useQuery({
    queryKey: ["vault", "history", userId, userId],
    queryFn: () => watchedHistory(userId!),
    enabled: !!userId && prefs.hideWatched,
  });
  return prefs.hideWatched && history.data ? watchedIndex(history.data) : new Set<string>();
}
