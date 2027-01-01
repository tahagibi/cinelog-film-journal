import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { FilmName } from "@/components/film-name";
import { useSeen } from "@/hooks/use-seen";
import { HideWatched, QuickAdd, PickOptions, RefreshPicks } from "@/components/picks";
import { useLibrary } from "@/hooks/use-library";
import { Shelf } from "@/components/journal";
import { rotatePicks } from "@/lib/journal";

import { SearchBox, SearchButton } from "@/components/search";
import { More } from "@/components/journal";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { Page } from "@/components/app-shell";
import { People } from "@/components/people";
import { Poster } from "@/components/poster";
import { EmptyState, ErrorNote, PosterRowSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";

import { useMe } from "@/hooks/use-me";
import {
  categories,
  seriesGenres,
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
  validateSearch: (
    s: Record<string, unknown>,
  ): { genre?: string; q?: string; series?: boolean } => ({
    ...(s["series"] === true ? { series: true } : {}),
    ...(typeof s["genre"] === "string" && s["genre"].length < 60 ? { genre: s["genre"] } : {}),
    ...(typeof s["q"] === "string" ? { q: s["q"].slice(0, 100) } : {}),
  }),
  component: Discover,
});

const grid = "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 xl:grid-cols-5";

function Discover() {
  const { userId } = useMe();
  const { t, lang } = useLang();

  const { prefs } = useLibrary();
  const seen = useSeen();
  const { genre: seed, q: term } = Route.useSearch();
  const [offset, setOffset] = useEntryState("discover.offset", 0);
  const q = "";
  const [sort, setSort] = useEntryState("discover.sort", "default");
  const [surprise, setSurprise] = useEntryState("discover.surprise", "");
  const tr = lang === "tr";
  const [series, setSeries] = useEntryState("discover.series", Route.useSearch().series ?? false);
  const [category, setCategory] = useEntryState<Category>("discover.category", "Trending");
  const [genre, setGenre] = useEntryState("discover.genre", seed ?? "");

  const [year, setYear] = useEntryState("discover.year", "");
  const [minimum, setMinimum] = useEntryState("discover.minimum", 0);
  const searchFn = useServerFn(searchFilms);
  const recsFn = useServerFn(getRecommendations);
  const selectedGenre = Object.values(TMDB_GENRES).includes(genre) ? genre : "";
  const films = useInfiniteQuery({
    queryKey: ["discovery", userId, q, category, lang, selectedGenre, ...(series ? ["tv"] : [])],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      searchFn({
        data: {
          q,
          category,
          series,
          genre: selectedGenre,
          page: pageParam,
          language: lang === "tr" ? "tr-TR" : "en-US",
        },
      }),
    getNextPageParam: (last, pages) => (last.more ? pages.length + 1 : undefined),
    enabled: !!userId,
    staleTime: 60000,
  });
  const recs = useQuery({
    queryKey: ["recs", 24, userId],
    queryFn: () => recsFn({ data: { limit: 24 } }),
    enabled: !!userId,
  });
  const unique = new Map<string, PickFilm>();
  for (const page of films.data?.pages ?? []) for (const f of page.results) unique.set(f.ref, f);
  const visible = filterFilms([...unique.values()], genre, year, minimum).filter(
    (f) => !seen.has(f.ref),
  );
  if (sort === "year") visible.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  if (sort === "rating") visible.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  if (sort === "title") visible.sort((a, b) => a.title.localeCompare(b.title, lang));
  const selected = visible.find((f) => f.ref === surprise);
  const picks = rotatePicks(
    recs.data?.items.filter((f) => !seen.has(f.ref)) ?? [],
    prefs.dismissed,
    offset,
    10,
  );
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
      <div className="mb-4">
        {term ? <SearchBox key={term} initial={term} /> : <SearchButton />}
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <div className="inline-flex gap-1 rounded-full border bg-card p-1">
            {[false, true].map((tv) => (
              <Button
                key={String(tv)}
                size="sm"
                className="rounded-full"
                aria-pressed={series === tv}
                variant={tv === series ? "default" : "ghost"}
                onClick={() => {
                  setSeries(tv);
                  if (tv && !seriesGenres.includes(genre)) setGenre("");
                  if (tv && theatrical) setCategory("Trending");
                }}
              >
                {tv ? (tr ? "Diziler" : "Series") : tr ? "Filmler" : "Films"}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ChoiceMenu
              icon="genre"
              className={genre ? "border-primary/60 bg-primary/10" : ""}

              value={genre}
              onValueChange={(choice) => setGenre(choice)}
              aria-label={t("Genre")}
            >
              <option value="">{t("All genres")}</option>
              {(series ? [...seriesGenres] : Object.values(TMDB_GENRES)).sort().map((g) => (
                <option key={g} value={g}>
                  {t(g)}
                </option>
              ))}
            </ChoiceMenu>
            <ChoiceMenu
              icon="rating"
              className={minimum ? "border-primary/60 bg-primary/10" : ""}

              value={minimum}
              onValueChange={(choice) => setMinimum(Number(choice))}
              aria-label={t("Minimum rating")}
            >
              <option value={0}>{t("All ratings")}</option>
              {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => (
                <option value={n} key={n}>
                  ★ {n.toLocaleString(tr ? "tr" : "en")}
                  {n === 5 ? "" : "+"}
                </option>
              ))}
            </ChoiceMenu>
          </div>
          <div className="flex flex-wrap gap-2">
            {(series ? categories.slice(0, 3) : categories).map((c) => (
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 items-center">
            <HideWatched />
            <ChoiceMenu
              value={year}
              onValueChange={(choice) => setYear(choice)}
              aria-label={t("Year")}
            >
              <option value="">{t("All years")}</option>
              {Array.from({ length: 150 }, (_, i) => new Date().getFullYear() + 5 - i).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </ChoiceMenu>

            <ChoiceMenu
              aria-label={tr ? "Sonuçları sırala" : "Sort results"}

              value={sort}
              onValueChange={(choice) => setSort(choice)}
            >
              <option value="default">{tr ? "Varsayılan sıra" : "Default order"}</option>
              <option value="rating">{tr ? "En yüksek puan" : "Highest rated"}</option>
              <option value="year">{tr ? "En yeniler" : "Newest"}</option>
              <option value="title">A–Z</option>
            </ChoiceMenu>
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
          {visible.length > 0 && !(catalogue && theatrical) && (
            <div className="flex flex-wrap gap-2 items-center text-sm">
              <span className="text-muted-foreground">
                {visible.length}{" "}
                {series
                  ? tr
                    ? "dizi gösteriliyor"
                    : "series shown"
                  : tr
                    ? "film gösteriliyor"
                    : "films shown"}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const pool =
                    visible.length > 1 ? visible.filter((f) => f.ref !== surprise) : visible;
                  setSurprise(pool[Math.floor(Math.random() * pool.length)]!.ref);
                }}
              >
                {series
                  ? tr
                    ? "Bana bir dizi seç"
                    : "Pick a series for me"
                  : tr
                    ? "Bana bir film seç"
                    : "Pick a film for me"}
              </Button>
              <span className="sr-only" role="status" aria-atomic="true">
                {selected &&
                  `${tr ? "Rastgele seçim" : "Random pick"} · ${selected.title} ${selected.year ?? ""}`}
              </span>
            </div>
          )}
          {catalogue && !theatrical && (
            <p className="text-xs text-muted-foreground">
              {t("CineLog catalogue · Based on visible reviews.")}
            </p>
          )}
          {filtered && films.hasNextPage && (
            <p className="text-xs text-muted-foreground">
              {tr
                ? "Filtreler yüklenen sonuçlara uygulanır. Daha fazla sonuç için aşağı kaydır."
                : "Filters apply to loaded results. Scroll down for more."}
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
            <EmptyState
              title={series ? (tr ? "Dizi bulunamadı" : "No series found") : t("No films found")}
            />
          ) : (
            <FilmGrid
              items={
                selected
                  ? [selected, ...visible.filter((item) => item.ref !== selected.ref)]
                  : visible
              }
              selectedRef={selected?.ref}
            />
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
      {!term && !filtered && (
        <Shelf items={prefs.recent} title={tr ? "Son görüntülenenler" : "Recently viewed"} />
      )}
      <section className="mt-10 space-y-4 border-t border-border pt-6">
        <h2 className="font-display text-2xl font-semibold">{t("For you")}</h2>
        <RefreshPicks
          reload={() => {
            setOffset((o) => o + 5);
            void recs.refetch();
          }}
        />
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
        ) : picks.length ? (
          <FilmGrid items={picks} picks />
        ) : (
          <EmptyState title={t("No picks yet")} />
        )}
      </section>
    </Page>
  );
}

function FilmGrid({
  items,
  picks = false,
  selectedRef,
}: {
  picks?: boolean;
  selectedRef?: string | undefined;
  items: (FilmLite & { reason?: string | null; score?: number | null; match?: number | null })[];
}) {
  const { t, lang } = useLang();
  return (
    <ul className={grid}>
      {items.map((f) => (
        <li key={f.ref} className="group relative min-w-0">
          <QuickAdd film={f} />
          <Link to="/film/$ref" params={{ ref: f.ref }} className="group block">
            <div
              className={
                f.ref === selectedRef ? "relative rounded-xl ring-2 ring-primary" : "relative"
              }
            >
              <Poster filmRef={f.ref} src={f.posterUrl} title={f.title} />
              {f.ref === selectedRef && (
                <span className="absolute inset-x-1 bottom-1 rounded-lg bg-primary px-1 py-1 text-center text-xs font-semibold text-primary-foreground">
                  {lang === "tr" ? "Rastgele seçim" : "Random pick"}
                </span>
              )}
              {f.match != null && (
                <span className="absolute left-1 top-1 rounded-full bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">
                  {f.match}% <span className="sr-only">{t("match")}</span>
                </span>
              )}
            </div>
            <span className="mt-2 block truncate text-sm font-medium group-hover:underline">
              <FilmName filmRef={f.ref} title={f.title} />
            </span>
            <span className="flex flex-wrap justify-between text-xs text-muted-foreground">
              {f.year}
              {f.score != null && (
                <span className="text-gold">
                  ★{" "}
                  {f.score.toLocaleString(lang, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </span>
              )}
            </span>
          </Link>
          {picks && <PickOptions film={f} />}
        </li>
      ))}
    </ul>
  );
}
