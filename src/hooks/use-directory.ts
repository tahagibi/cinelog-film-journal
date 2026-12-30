import { useInfiniteQuery } from "@tanstack/react-query";
import { connections, memberPage } from "@/lib/api";
import { useExclusions } from "./use-exclusions";
import { useSearchTerm } from "./use-search-term";

// Page through accepted follows first, then browse other visible accounts.
export function useDirectory(user: string | null | undefined, value: string, open: boolean) {
  const input = value.trim().replace(/^@/, "");
  const term = useSearchTerm(input);
  const blocked = useExclusions(user ?? null);
  const ready = input === term;
  const people = useInfiniteQuery({
    queryKey: ["follows", "directory", user, term],
    enabled: !!user && open && ready,
    initialPageParam: { following: true, offset: 0 },
    queryFn: async ({ pageParam: { following, offset } }) => {
      if (following) {
        const friends = await connections(user!, "following", offset, term).catch(() => []);
        if (friends.length > 30)
          return { items: friends.slice(0, 30), next: { following: true, offset: offset + 1 } };
        const rest = await memberPage(term, 0, true).catch((error) => {
          if (!friends.length) throw error;
          return { items: [], next: null };
        });
        return {
          items: [...friends, ...rest.items],
          next: rest.next === null ? null : { following: false, offset: rest.next },
        };
      }
      const page = await memberPage(term, offset, true);
      return {
        items: page.items,
        next: page.next === null ? null : { following: false, offset: page.next },
      };
    },
    getNextPageParam: (page) => page.next ?? undefined,
    retry: 1,
    gcTime: 0,
  });
  const seen = new Set([user, ...blocked]);
  const results = ready
    ? (people.data?.pages.flatMap((page) => page.items) ?? []).filter((p) => {
        if (seen.has(p.user_id)) return false;
        seen.add(p.user_id);
        return true;
      })
    : [];
  return { people, results, ready };
}
