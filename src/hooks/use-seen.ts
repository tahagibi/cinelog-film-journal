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
  return new Set(
    prefs.hideWatched ? history.data?.flatMap((r) => [r.film.ref, r.film.tmdbRef]) : [],
  );
}
