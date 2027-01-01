import { useState, useLayoutEffect, useRef, useEffect } from "react";
import { ArrowUp, Shuffle } from "lucide-react";
import { useEntryState, useResumePages } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { FilmName } from "@/components/film-name";
import { useSeen } from "@/hooks/use-seen";
import { HideWatched, QuickAdd, PickOptions, RefreshPicks } from "@/components/picks";
import { useLibrary } from "@/hooks/use-library";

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
  randomPick,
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

type Section = "browse" | "personal" | "recent";

function BackToTop() {
  const [show, setShow] = useState(false);
  const { lang } = useLang();
  useEffect(() => {
    const update = () => setShow(window.scrollY > 400);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return show ? (
    <Button
      size="icon"
      className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 rounded-full shadow-lg lg:bottom-6 lg:right-6"
      aria-label={lang === "tr" ? "Başa dön" : "Back to top"}
      onClick={() => window.scrollTo(0, 0)}
    >
      <ArrowUp />
    </Button>
  ) : null;
}

function Discover() {
  const [section, setSection] = useEntryState<Section>("discover.section", "browse");
  const [browse, saveBrowse] = useEntryState("discover.y.browse", 0);
  const [personal, savePersonal] = useEntryState("discover.y.personal", 0);
  const [recent, saveRecent] = useEntryState("discover.y.recent", 0);
  const restore = useRef<number | null>(null);
  function switchSection(next: Section) {
    if (next === section) return;
    const y = window.scrollY;
    const save = { browse: saveBrowse, personal: savePersonal, recent: saveRecent };
    save[section](y);
    restore.current = { browse, personal, recent }[next];
    setSection(next);
  }
  useLayoutEffect(() => {
    const y = restore.current;
    if (y === null) return;
    restore.current = null;
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, stop);
    };
    const attempt = () => {
      window.scrollTo(0, y);
      if (window.scrollY >= y - 1) stop();
    };
    const observer = new ResizeObserver(attempt);
    const timer = setTimeout(stop, 15000);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    for (const event of events) window.addEventListener(event, stop, { passive: true });
    observer.observe(document.body);
    attempt();
    return stop;
  }, [section]);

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
    getNextPageParam: (last, pages) =>
      last.more && pages.length < 500 ? pages.length + 1 : undefined,
    enabled: !!userId,
    staleTime: 60000,
  });
  useResumePages("discover." + [series, category, lang, selectedGenre].join("."), films);
  const recs = useQuery({
    queryKey: ["recs", 24, userId],
    queryFn: () => recsFn({ data: { limit: 24 } }),
    enabled: !!userId && section === "personal",
  });
  function eligible(pages: { results: PickFilm[] }[]) {
    const unique = new Map<string, PickFilm>();
    for (const page of pages) for (const f of page.results) unique.set(f.ref, f);
    return filterFilms([...unique.values()], genre, year, minimum).filter((f) => !seen.has(f.ref));
  }
  const visible = eligible(films.data?.pages ?? []);
  if (sort === "year") visible.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  if (sort === "rating") visible.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  if (sort === "title") visible.sort((a, b) => a.title.localeCompare(b.title, lang));
  const selected = visible.find((f) => f.ref === surprise);
  const scope = JSON.stringify([userId, series, category, genre, year, minimum, prefs.hideWatched]);
  const [draws, rememberDraws] = useEntryState<string[]>("discover.draws." + scope, []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"retry" | "more" | "only" | null>(null);
  const request = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    setBusy(false);
    setNotice(null);
    return () => {
      request.current = null;
    };
  }, [scope, section, lang]);
  async function choose() {
    if (busy) return;
    const token = Symbol();
    request.current = token;
    setBusy(true);
    setNotice(null);
    try {
      let candidates = visible;
      let more = films.hasNextPage;
      let pick = randomPick(candidates, draws, surprise, more);
      // Limit consecutive network requests for sparse year/rating combinations.
      for (let i = 0; !pick && more && i < 5; i++) {
        const result = await films.fetchNextPage({ cancelRefetch: false });
        if (token !== request.current) return;
        if (result.isError || !result.data) {
          setNotice("retry");
          return;
        }
        candidates = eligible(result.data.pages);
        more = result.hasNextPage;
        pick = randomPick(candidates, draws, surprise, more);
      }
      if (!pick) {
        setNotice("more");
        return;
      }
      if (pick.ref === surprise) setNotice("only");
      rememberDraws(pick.history);
      setSurprise(pick.ref);
      if (pick.remaining <= 3 && more) void films.fetchNextPage({ cancelRefetch: false });
    } catch {
      if (token === request.current) setNotice("retry");
    } finally {
      if (token === request.current) setBusy(false);
    }
  }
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
      <nav
        aria-label={t("Discover")}
        className="sticky top-14 z-20 mb-5 flex gap-1 border-b border-border bg-background/95 py-2 backdrop-blur lg:top-0"
      >
        {(["browse", "personal", "recent"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => switchSection(id)}
            className={`min-h-10 rounded-full px-2 text-xs font-semibold transition-colors sm:px-5 sm:text-sm ${section === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card hover:text-foreground"}`}
          >
            {id === "browse"
              ? t("Discover")
              : id === "personal"
                ? t("For you")
                : tr
                  ? "Son görüntülenenler"
                  : "Recently viewed"}
          </button>
        ))}
      </nav>
      <BackToTop />
      <div className="grid grid-cols-1 items-start gap-5 xl:gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="contents xl:block xl:min-w-0 xl:space-y-5">
          {section === "browse" && (
            <>
              <div className="order-1 min-w-0 space-y-5">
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
                    {Array.from({ length: 150 }, (_, i) => new Date().getFullYear() + 5 - i).map(
                      (y) => (
                        <option key={y}>{y}</option>
                      ),
                    )}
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
                      disabled={busy}
                      aria-busy={busy}
                      onClick={choose}
                    >
                      <Shuffle className="size-4" />
                      {busy
                        ? tr
                          ? "Aranıyor…"
                          : "Searching…"
                        : series
                          ? tr
                            ? "Bana bir dizi seç"
                            : "Pick a series for me"
                          : tr
                            ? "Bana bir film seç"
                            : "Pick a film for me"}
                    </Button>
                    {notice && (
                      <span role="status" className="text-xs text-muted-foreground">
                        {notice === "retry"
                          ? tr
                            ? "Filmler yüklenemedi. Tekrar dene."
                            : "Could not load results. Try again."
                          : notice === "only"
                            ? tr
                              ? "Bu filtrelerle tek sonuç var."
                              : "Only one match for these filters."
                            : tr
                              ? "Daha fazla sonuç aramak için tekrar seç."
                              : "Pick again to search more results."}
                      </span>
                    )}
                    <span className="sr-only" role="status" aria-atomic="true">
                      {selected &&
                        `${tr ? "Rastgele seçim" : "Random pick"} · ${selected.title} ${selected.year ?? ""}`}
                    </span>
                  </div>
                )}
              </div>
              <div className="order-3 min-w-0 space-y-5">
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
                    title={
                      series ? (tr ? "Dizi bulunamadı" : "No series found") : t("No films found")
                    }
                  />
                ) : (
                  <FilmGrid
                    items={selected ? visible.filter((f) => f.ref !== selected.ref) : visible}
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
            </>
          )}
          {section === "recent" && (
            <section className="order-1 min-w-0">
              {prefs.recent.length ? (
                <FilmGrid items={prefs.recent} />
              ) : (
                <EmptyState
                  title={
                    tr
                      ? "Henüz bir film veya dizi görüntülemedin."
                      : "No recently viewed films or series."
                  }
                />
              )}
            </section>
          )}
          {section === "personal" && (
            <section className="order-1 min-w-0 space-y-4">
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
          )}
        </div>
        <div className="contents xl:block xl:min-w-0 xl:space-y-5">
          {section === "browse" && selected && !(catalogue && theatrical) && (
            <RandomCard film={selected} />
          )}
          <aside
            id="people"
            className="order-4 scroll-mt-32 min-w-0 rounded-xl border border-border bg-card p-4"
          >
            <People searchable />
          </aside>
        </div>
      </div>
    </Page>
  );
}

function RandomCard({ film }: { film: PickFilm }) {
  const { lang } = useLang();
  return (
    <section className="order-2 min-w-0 rounded-2xl border border-primary/40 bg-card p-3 xl:p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <Shuffle className="size-4 text-primary" />
        {lang === "tr" ? "Rastgele seçim" : "Random pick"}
      </h2>
      <div className="group relative min-w-0">
        <div className="absolute left-0 top-0 w-28 xl:w-full">
          <QuickAdd film={film} />
        </div>
        <Link
          to="/film/$ref"
          params={{ ref: film.ref }}
          className="flex items-center gap-4 xl:block"
        >
          <div className="w-28 shrink-0 xl:w-full">
            <Poster filmRef={film.ref} src={film.posterUrl} title={film.title} priority />
          </div>
          <div className="min-w-0 xl:mt-3">
            <div className="text-base font-semibold [overflow-wrap:anywhere] group-hover:underline">
              <FilmName filmRef={film.ref} title={film.title} />
            </div>
            <div className="mt-1 flex flex-wrap gap-3 text-sm text-muted-foreground">
              {film.year}
              {film.score != null && (
                <span className="text-gold">
                  ★{" "}
                  {film.score.toLocaleString(lang, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>
    </section>
  );
}

function FilmGrid({
  items,
  picks = false,
}: {
  picks?: boolean;
  items: (FilmLite & { reason?: string | null; score?: number | null; match?: number | null })[];
}) {
  const { t, lang } = useLang();
  return (
    <ul className={grid}>
      {items.map((f) => (
        <li key={f.ref} className="group relative min-w-0">
          <QuickAdd film={f} />
          <Link to="/film/$ref" params={{ ref: f.ref }} className="group block">
            <div className="relative">
              <Poster filmRef={f.ref} src={f.posterUrl} title={f.title} />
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
