import { More } from "./journal";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSearchTerm } from "@/hooks/use-search-term";
import { useState } from "react";
import { FollowButton } from "@/components/follow-button";
import { MemberAvatar } from "@/components/member-avatar";
import { ErrorNote } from "@/components/states";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { searchProfiles, suggestedProfiles } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export function People({
  searchable = false,
  query = "",
}: {
  searchable?: boolean;
  query?: string;
}) {
  const { t } = useLang();
  const { userId } = useMe();
  const [value, setValue] = useState("");
  const debounced = useSearchTerm(value);
  const term = query || debounced;
  const people = useInfiniteQuery({
    initialPageParam: 0,
    queryKey: term ? ["people", "paged", term, userId] : ["suggested", "paged", 6, userId],
    queryFn: async ({ pageParam }) =>
      term ? await searchProfiles(term, pageParam) : await suggestedProfiles(6),
    getNextPageParam: (p, pages) => (term && p.length === 20 ? pages.length : undefined),
    enabled: !!userId,
  });
  return (
    <section className="w-full min-w-0 space-y-4 text-left">
      <h2 className="font-display text-xl font-semibold">
        {t(term ? "People" : "People to follow")}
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
        <p role="status">{t("Loading")}…</p>
      ) : !people.data.pages[0]?.length ? (
        <p className="text-sm text-muted-foreground">
          {t(term ? "No people found" : "No suggestions yet")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {people.data.pages.flat().map((p) => (
            <li key={p.user_id} className="flex items-center justify-between gap-2 py-3">
              <Link
                to="/u/$username"
                params={{ username: p.username }}
                className="flex min-w-0 items-center gap-2"
              >
                <MemberAvatar name={p.display_name} src={p.avatar_url} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.display_name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    @{p.username}
                  </span>
                </span>
              </Link>
              <FollowButton targetId={p.user_id} name={p.display_name} />
            </li>
          ))}
        </ul>
      )}
      {people.hasNextPage && (
        <More
          busy={people.isFetching}
          failed={people.isFetchNextPageError}
          load={() => void people.fetchNextPage()}
        />
      )}
    </section>
  );
}
