import { SearchBox } from "@/components/search";
import { More } from "@/components/journal";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Page } from "@/components/app-shell";
import { People } from "@/components/people";
import { Poster } from "@/components/poster";
import { EmptyState, ErrorNote, PosterRowSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";

import { useMe } from "@/hooks/use-me";
import {
  categories,
  filterFilms,
  TMDB_GENRES,
  type Category,
  type PickFilm,
} from "@/lib/discovery";
import { searchFilms, getRecommendations } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";
import type { FilmLite } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/discover")({
  head: () => pageHead("Discover", "CineLog"),
  component: Discover,
});

const grid = "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 xl:grid-cols-5";
const select = "h-10 min-w-0 rounded-md border border-input bg-card px-2 text-sm";

function Discover() {
  const { userId } = useMe();
  const { t, lang } = useLang();

  const q = "";
  const [category, setCategory] = useState<Category>("Trending");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [minimum, setMinimum] = useState(0);
  const searchFn = useServerFn(searchFilms);
  const recsFn = useServerFn(getRecommendations);
  const films = useInfiniteQuery({
    queryKey: ["discovery", userId, q, category, lang],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      searchFn({
        data: { q, category, page: pageParam, language: lang === "tr" ? "tr-TR" : "en-US" },
      }),
    getNextPageParam: (last, pages) => (last.more ? pages.length + 1 : undefined),
    enabled: !!userId,
    staleTime: 60000,
  });
  const recs = useQuery({
    queryKey: ["recs", 10, userId],
    queryFn: () => recsFn({ data: { limit: 10 } }),
    enabled: !!userId,
  });
  const unique = new Map<string, PickFilm>();
  for (const page of films.data?.pages ?? []) for (const f of page.results) unique.set(f.ref, f);
  const visible = filterFilms([...unique.values()], genre, year, minimum);
  const catalogue = films.data?.pages[0]?.mode === "catalogue";
  const theatrical = !q && (category === "Now playing" || category === "Coming soon");
  const filtered = !!(genre || year || minimum);
  return (
    <Page
      title={t("Discover")}
      actions={
        <a href="#people" className="text-sm underline underline-offset-4 xl:hidden">
          {t("Search people")}
        </a>
      }
    >
      <div className="mb-8">
        <SearchBox />
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button
                key={c}
                size="sm"
                aria-pressed={category === c}
                variant={category === c ? "default" : "outline"}
                onClick={() => {
                  setCategory(c);
                }}
              >
                {t(c)}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <select
              className={select}
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label={t("Genre")}
            >
              <option value="">{t("All genres")}</option>
              {Object.values(TMDB_GENRES)
                .sort()
                .map((g) => (
                  <option key={g} value={g}>
                    {t(g)}
                  </option>
                ))}
            </select>
            <select
              className={select}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              aria-label={t("Year")}
            >
              <option value="">{t("All years")}</option>
              {Array.from({ length: 150 }, (_, i) => new Date().getFullYear() + 5 - i).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <select
              className={select}
              value={minimum}
              onChange={(e) => setMinimum(Number(e.target.value))}
              aria-label={t("Minimum rating")}
            >
              <option value={0}>{t("All ratings")}</option>
              {[1, 2, 3, 3.5, 4, 4.5, 5].map((n) => (
                <option value={n} key={n}>
                  ★ {n}+
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">
              {t(q ? "Search results" : category)}
              {theatrical ? " · Türkiye" : ""}
            </h2>
            {filtered && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setGenre("");
                  setYear("");
                  setMinimum(0);
                }}
              >
                {t("Clear filters")}
              </Button>
            )}
          </div>
          {catalogue && !theatrical && (
            <p className="text-xs text-muted-foreground">
              {t("CineLog catalogue · Based on visible reviews.")}
            </p>
          )}
          {filtered && films.hasNextPage && (
            <p className="text-xs text-muted-foreground">
              {t("Filters apply to loaded films. Load more for additional matches.")}
            </p>
          )}
          {films.isError && !films.data ? (
            <ErrorNote message={t("Search failed.")} onRetry={() => void films.refetch()} />
          ) : !films.data ? (
            <PosterRowSkeleton className={grid} count={5} />
          ) : catalogue && theatrical ? (
            <EmptyState title={t("Release dates unavailable")}>
              {t("Live TMDB data is needed for cinema listings.")}
            </EmptyState>
          ) : !visible.length ? (
            <EmptyState title={t("No films found")} />
          ) : (
            <FilmGrid items={visible} />
          )}
          {films.hasNextPage && (
            <More
              busy={films.isFetching}
              failed={films.isFetchNextPageError}
              load={() => void films.fetchNextPage()}
            />
          )}
        </div>
        <aside
          id="people"
          className="scroll-mt-20 min-w-0 rounded-xl border border-border bg-card p-4"
        >
          <People searchable />
        </aside>
      </div>
      <section className="mt-10 space-y-4 border-t border-border pt-6">
        <h2 className="font-display text-2xl font-semibold">{t("For you")}</h2>
        {!recs.data?.personalised && (
          <p className="text-sm text-muted-foreground">
            {t("Rate films four stars or higher to personalise these picks.")}
          </p>
        )}
        {recs.isError ? (
          <ErrorNote
            message={t("Your picks could not be loaded.")}
            onRetry={() => void recs.refetch()}
          />
        ) : !recs.data ? (
          <PosterRowSkeleton count={5} className={grid} />
        ) : recs.data.items.length ? (
          <FilmGrid items={recs.data.items} />
        ) : (
          <EmptyState title={t("No picks yet")} />
        )}
      </section>
    </Page>
  );
}

function FilmGrid({
  items,
}: {
  items: (FilmLite & { score?: number | null; match?: number | null })[];
}) {
  const { t, lang } = useLang();
  return (
    <ul className={grid}>
      {items.map((f) => (
        <li key={f.ref} className="min-w-0">
          <Link to="/film/$ref" params={{ ref: f.ref }} className="group block">
            <div className="relative">
              <Poster src={f.posterUrl} title={f.title} />
              {f.match != null && (
                <span className="absolute left-1 top-1 rounded-full bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">
                  {f.match}% <span className="sr-only">{t("match")}</span>
                </span>
              )}
            </div>
            <span className="mt-2 block truncate text-sm font-medium group-hover:underline">
              {f.title}
            </span>
            <span className="flex flex-wrap justify-between text-xs text-muted-foreground">
              {f.year}
              {f.score != null && <span className="text-gold">★ {f.score.toFixed(1)}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
