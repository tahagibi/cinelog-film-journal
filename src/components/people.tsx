import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { OfficialMark } from "./official";
import { useExclusions } from "@/hooks/use-exclusions";
import { together } from "@/lib/journal";
import { More } from "./journal";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSearchTerm } from "@/hooks/use-search-term";

import { FollowButton } from "@/components/follow-button";
import { MemberAvatar } from "@/components/member-avatar";
import { ErrorNote } from "@/components/states";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { memberPage, suggestedProfiles, watchedHistory } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export function People({
  searchable = false,
  expanded,
  query = "",
}: {
  searchable?: boolean;
  expanded?: boolean;
  query?: string;
}) {
  const { t } = useLang();
  const { userId } = useMe();
  const [value, setValue] = useEntryState("people.query." + searchable, "");
  const debounced = useSearchTerm(value);
  const term = query || debounced;
  const people = useInfiniteQuery({
    initialPageParam: 0,
    queryKey:
      term || expanded
        ? ["people", "paged", term, userId, !!expanded]
        : ["suggested", "paged", 6, userId],
    queryFn: async ({ pageParam }) =>
      term || expanded
        ? await memberPage(term, pageParam, !!expanded)
        : { items: await suggestedProfiles(6), next: null },
    getNextPageParam: (p) => p.next ?? undefined,
    enabled: !!userId,
  });
  const blocked = useExclusions(userId);
  const visible =
    people.data?.pages
      .map((p) => p.items)
      .flat()
      .filter((p) => !blocked.includes(p.user_id)) ?? [];
  return (
    <section className="w-full min-w-0 space-y-4 text-left">
      <h2 className="font-display text-xl font-semibold">
        {t(term || expanded ? "People" : "People to follow")}
      </h2>
      {searchable && (
        <Input
          type="search"
          maxLength={60}
          placeholder={t("Search people")}
          aria-label={t("Search people")}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      )}
      {people.isError ? (
        <ErrorNote message={t("Search failed.")} onRetry={() => void people.refetch()} />
      ) : !people.data || term !== (query || value.trim()) ? (
        <CineLoading compact />
      ) : !visible.length ? (
        <p className="text-sm text-muted-foreground">
          {t(term ? "No people found" : "No suggestions yet")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {visible.slice(0, expanded === false ? 5 : undefined).map((p) => (
            <li key={p.user_id} className="flex items-center justify-between gap-2 py-3">
              <Link
                to="/u/$username"
                params={{ username: p.username }}
                className="flex min-w-0 items-center gap-2"
              >
                <MemberAvatar name={p.display_name} src={p.avatar_url} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {p.display_name} <OfficialMark id={p.user_id} />
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    @{p.username}
                  </span>
                  {!term && !p.is_private && userId && <SharedTaste me={userId} id={p.user_id} />}
                </span>
              </Link>
              <FollowButton targetId={p.user_id} name={p.display_name} />
            </li>
          ))}
        </ul>
      )}
      {expanded !== false && people.hasNextPage && (
        <More
          busy={people.isFetching}
          failed={people.isFetchNextPageError}
          load={() => void people.fetchNextPage()}
        />
      )}
    </section>
  );
}

function SharedTaste({ me, id }: { me: string; id: string }) {
  const tr = useLang().lang === "tr";
  const self = useQuery({
    queryKey: ["vault", "history", me, me],
    queryFn: () => watchedHistory(me),
  });
  const other = useQuery({
    queryKey: ["vault", "history", me, id],
    queryFn: () => watchedHistory(id),
    enabled: !!self.data?.length,
    staleTime: 180000,
  });
  if (!self.data?.length || !other.data?.length) return null;
  const { shared, score } = together(self.data, other.data, []);
  return (
    <span className="block text-xs text-muted-foreground">
      {score !== null && <strong className="text-gold">{score}% · </strong>}
      {shared} {tr ? "ortak film" : "in common"}
    </span>
  );
}
