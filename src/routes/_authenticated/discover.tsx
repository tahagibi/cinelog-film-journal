import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { Page } from "@/components/app-shell";
import { FollowButton } from "@/components/follow-button";
import { MemberAvatar } from "@/components/member-avatar";
import { Poster } from "@/components/poster";
import { EmptyState, ErrorNote, POSTER_GRID, PosterRowSkeleton } from "@/components/states";
import { useMe } from "@/hooks/use-me";
import { searchProfiles, suggestedProfiles } from "@/lib/api";
import { searchFilms } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/discover")({
  head: () => pageHead("Discover", "CineLog"),
  component: Discover,
});

const INPUT = "h-10 w-full max-w-md rounded-md border border-input bg-card px-3 text-sm";

function Discover() {
  const { userId } = useMe();
  const { t } = useLang();
  const searchFn = useServerFn(searchFilms);
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const term = q.trim();
  const person = who.trim();
  const films = useQuery({ queryKey: ["search", term], queryFn: () => searchFn({ data: { q: term } }), enabled: !!userId && !!term });
  const people = useQuery({
    queryKey: person ? ["people", person] : ["suggested", 6],
    queryFn: async (): Promise<{ user_id: string; username: string; display_name: string; avatar_url: string | null }[]> =>
      person ? searchProfiles(person) : suggestedProfiles(6),
    enabled: !!userId,
  });

  return (
    <Page title={t("Discover")}>
      <input type="search" className={INPUT} value={q} maxLength={100} onChange={(e) => setQ(e.target.value)}
        placeholder={t("Search films")} aria-label={t("Search films")} />
      <div className="mt-5">
        {films.data?.mode === "catalogue" ? <p className="mb-3 text-xs text-muted-foreground">{t("Showing the CineLog catalogue only.")}</p> : null}
        {!term ? null : films.isError ? (
          <ErrorNote message={t("Search failed.")} onRetry={() => void films.refetch()} />
        ) : !films.data ? (
          <PosterRowSkeleton count={6} className={POSTER_GRID} />
        ) : films.data.results.length === 0 ? (
          <EmptyState title={t("No films found")} />
        ) : (
          <ul className={POSTER_GRID}>
            {films.data.results.map((f) => (
              <li key={f.ref} className="min-w-0">
                <Link to="/film/$ref" params={{ ref: f.ref }} className="block">
                  <Poster src={f.posterUrl} title={f.title} />
                  <span className="mt-2 block truncate text-[13px] font-medium">{f.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2 className="mb-3 mt-10 font-display text-xl font-semibold">{t("People to follow")}</h2>
      <input type="search" className={INPUT} value={who} onChange={(e) => setWho(e.target.value)}
        placeholder={t("Search people")} aria-label={t("Search people")} />
      {people.isError ? <div className="mt-4"><ErrorNote message={t("Search failed.")} onRetry={() => void people.refetch()} /></div> : null}
      {people.data?.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("No people found")}</p> : null}
      <ul className="mt-4 max-w-md space-y-3">
        {people.data?.map((p) => (
          <li key={p.user_id} className="flex items-center justify-between gap-3">
            <Link to="/u/$username" params={{ username: p.username }} className="flex min-w-0 items-center gap-2.5">
              <MemberAvatar name={p.display_name} src={p.avatar_url} />
              <span className="truncate text-sm">{p.display_name}</span>
            </Link>
            <FollowButton targetId={p.user_id} name={p.display_name} />
          </li>
        ))}
      </ul>
    </Page>
  );
}
