import { SaveList } from "./save-list";
import { discoverLists } from "@/lib/text-posts.functions";
import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { FilmName } from "@/components/film-name";
import { useSeen } from "@/hooks/use-seen";
import { HideWatched, QuickAdd } from "./picks";
import { Posts } from "./posts";
import { useEffect, useState, useRef } from "react";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useSearchTerm } from "@/hooks/use-search-term";
import { searchArtists, searchFilms } from "@/lib/films.functions";
import { reviewPage, sharedCatalogue } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { closeMatch } from "@/lib/journal";
import { filterFilms } from "@/lib/discovery";
import { TMDB_GENRES, seriesGenres } from "@/lib/discovery";
import { People } from "./people";
import { Artist } from "./cinema";
import { ReviewCard } from "./review-card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogTrigger, DialogTitle, DialogContent } from "./ui/dialog";
import { More, Shelf } from "./journal";
import { Poster } from "./poster";
import { ErrorNote } from "./states";

export function SearchButton({
  compact = false,
  onToggle,
}: {
  compact?: boolean;
  onToggle?: (open: boolean) => void;
}) {
  const tr = useLang().lang === "tr";
  const [open, setOpen] = useEntryState("search.open." + compact, false);
  useRouterState({ select: (s) => s.location.state.__TSR_key });

  useEffect(() => onToggle?.(open), [open, onToggle]);
  const title = tr ? "CineLog’da ara" : "Search CineLog";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          data-cinelog-search=""
          aria-label={title}
          variant={compact ? "ghost" : "outline"}
          className={
            compact
              ? open
                ? "h-11 shrink-0 rounded-full bg-primary px-2 text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                : "h-11 w-[36px] shrink-0 rounded-full p-0 min-[380px]:w-11"
              : "w-full justify-start bg-card text-muted-foreground"
          }
        >
          <Search className={compact ? "size-5" : "size-4"} />
          {compact && open && (tr ? "Ara" : "Search")}
          {!compact && title}
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        data-resume="search"
        overlayClassName={compact ? "top-14" : ""}
        className={
          compact
            ? "top-14 translate-y-0 max-h-[calc(100dvh-3.5rem)] h-[calc(100dvh-3.5rem)] overflow-y-auto content-start max-w-3xl rounded-none sm:rounded-b-xl"
            : "max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none max-h-dvh overflow-y-auto content-start sm:max-h-[85dvh] sm:max-w-3xl"
        }
      >
        <DialogTitle>{title}</DialogTitle>
        <SearchBox />
      </DialogContent>
    </Dialog>
  );
}
export function SearchBox({ close, initial = "" }: { close?: () => void; initial?: string }) {
  const { userId } = useMe();
  const { prefs, update } = useLibrary();
  const [value, setValue] = useEntryState("search.value", initial);
  const q = useSearchTerm(value);
  const [tab, setTab] = useEntryState(
    "search.tab",
    initial.startsWith("#") ? 4 : initial.startsWith("@") ? 2 : 0,
  );
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const labels = tr
    ? [
        "Tümü",
        "Filmler",
        "Kullanıcılar",
        "Gönderiler",
        "Etiketler",
        "Listeler",
        "Oyuncular",
        "Yönetmenler",
        "Diziler",
      ]
    : ["All", "Films", "People", "Posts", "Tags", "Lists", "Actors", "Directors", "Series"];
  const active = !value.trim() && !tab ? 1 : tab;
  const [genre, setGenre] = useEntryState("search.genre", "");
  const [expanded, setExpanded] = useEntryState("search.expanded", false);
  function choose(index: number) {
    if (index !== active) setGenre("");
    setTab(index);
    setExpanded(false);
    remember(value);
  }
  function remember(term: string) {
    if (term.trim())
      update({
        history: [term.trim(), ...prefs.history.filter((s) => s !== term.trim())].slice(0, 8),
      });
  }
  function select(term: string) {
    setTab(term.startsWith("#") ? 4 : term.startsWith("@") ? 2 : 0);
    setExpanded(false);
    setGenre("");
    setValue(term);
    remember(term);
  }
  return (
    <div className="min-w-0 space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          remember(value);
          setTab(value.startsWith("#") ? 4 : value.startsWith("@") ? 2 : tab);
        }}
      >
        <Input
          className="h-11 bg-card"
          type="search"
          maxLength={100}
          value={value}
          onChange={(e) => {
            setExpanded(false);
            setValue(e.target.value);
            if (!e.target.value || e.target.value.startsWith("@") || e.target.value.startsWith("#"))
              setGenre("");
            if (!e.target.value) setTab(0);
            else if (e.target.value.startsWith("@")) setTab(2);
            else if (e.target.value.startsWith("#")) setTab(4);
          }}
          placeholder={
            tr
              ? "Film, dizi, kullanıcı, oyuncu veya #etiket ara"
              : "Search films, series, people, actors or #tags"
          }
          aria-label={tr ? "CineLog’da ara" : "Search CineLog"}
        />
        <Button className="h-11" aria-label={tr ? "Ara" : "Search"}>
          <Search />
        </Button>
      </form>
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={tr ? "Kategoriler" : "Categories"}
      >
        {(value.trim() ? [0, 1, 8, 6, 7, 2, 3, 4, 5] : [1, 8, 6, 7, 2, 3, 4, 5]).map((i) => (
          <Button
            type="button"
            size="sm"
            key={i}
            aria-pressed={active === i}
            variant={active === i ? "default" : "outline"}
            className="cursor-pointer rounded-full px-3"
            onClick={() => choose(i)}
          >
            {labels[i]}
          </Button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold">
          {(active === 8 || active === 1) && genre
            ? t(genre)
            : !value.trim() && active === 8
              ? tr
                ? "Trend diziler"
                : "Trending series"
              : !value.trim() && active === 1
                ? tr
                  ? "Trend filmler"
                  : "Trending films"
                : labels[active]}
        </h3>
        {active !== 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            className="shrink-0 cursor-pointer rounded-full border bg-card px-3 py-2 text-xs font-medium transition-colors hover:border-primary hover:bg-primary/10"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (tr ? "Daha az göster" : "Show less") : tr ? "Hepsini göster" : "Show all"}
          </button>
        )}
      </div>
      {q === value.trim() ? (
        <div
          className="min-w-0"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) {
              remember(q);
              close?.();
            }
          }}
        >
          <Results
            key={q + ":" + active}
            genre={genre}
            setGenre={setGenre}
            term={q}
            tab={active}
            expanded={expanded}
            choose={(i) => {
              choose(i);
              setExpanded(true);
            }}
          />
        </div>
      ) : (
        <CineLoading compact />
      )}
      {!value.trim() && !expanded && (
        <>
          {!!prefs.history.length && (
            <div className="flex flex-wrap items-center gap-2">
              <small>{tr ? "Son aramalar" : "Recent"}</small>
              {prefs.history.map((s) => (
                <span key={s} className="flex max-w-full rounded-md bg-secondary">
                  <Button className="min-w-0" variant="ghost" size="sm" onClick={() => select(s)}>
                    <span className="truncate">{s}</span>
                  </Button>
                  <button
                    className="px-3 hover:text-primary"
                    aria-label={(tr ? "Aramayı sil " : "Remove search ") + s}
                    onClick={() => update({ history: prefs.history.filter((item) => item !== s) })}
                  >
                    ×
                  </button>
                </span>
              ))}
              <Button variant="ghost" size="sm" onClick={() => update({ history: [] })}>
                {tr ? "Temizle" : "Clear"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function Results({
  genre,
  setGenre,
  term,
  tab,
  choose,
  expanded,
}: {
  genre: string;
  setGenre: (g: string) => void;
  term: string;
  expanded: boolean;
  tab: number;
  choose: (tab: number) => void;
}) {
  const { prefs } = useLibrary();
  const { t, lang } = useLang();
  const grid = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(3);
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const resize = () => {
      const width = el.clientWidth;
      setColumns(width >= 620 ? 5 : width >= 440 ? 4 : 3);
    };
    resize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const previewCount = columns * (tab === 1 || tab === 8 ? 3 : 1);
  const tr = lang === "tr";
  const { userId } = useMe();
  const movies = useServerFn(searchFilms),
    artists = useServerFn(searchArtists);
  const films = useInfiniteQuery({
    queryKey: ["discovery", userId, term, "Trending", lang, genre, ...(tab === 8 ? ["tv"] : [])],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      movies({
        data: {
          q: term,
          series: tab === 8,
          genre,
          page: pageParam,
          category: "Trending",
          language: lang === "tr" ? "tr-TR" : "en-US",
        },
      }),
    getNextPageParam: (p, all) => (p.more && all.length < 500 ? all.length + 1 : undefined),
    enabled: tab < 2 || tab === 8,
  });
  const seen = useSeen();
  const seriesPreview = useQuery({
    queryKey: ["series-preview", userId, term, lang],
    enabled: tab === 0 && !!term,
    queryFn: () =>
      movies({
        data: {
          q: term,
          category: "Trending",
          page: 1,
          series: true,
          language: tr ? "tr-TR" : "en-US",
        },
      }),
    staleTime: 60000,
  });
  const shows = seriesPreview.data?.results.filter((f) => !seen.has(f.ref)) ?? [];
  const persons = useInfiniteQuery({
    queryKey: ["artists", term, lang],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      artists({ data: { query: term, language: tr ? "tr-TR" : "en-US", page: pageParam } }),
    getNextPageParam: (p, all) => (p?.more ? all.length + 1 : undefined),
    enabled: !tab || tab === 6 || tab === 7,
  });
  const posts = useInfiniteQuery({
    queryKey: ["reviews", "search", userId, term, tab],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      reviewPage({ term: tab === 4 ? "#" + term.replace(/^#/, "") : term }, pageParam),
    getNextPageParam: (p, all) => (p.more ? all.length : undefined),
    enabled: !tab || tab === 3 || tab === 4,
  });
  const [year, setYear] = useEntryState("search.year." + tab + term, ""),
    [score, setScore] = useEntryState("search.score." + tab + term, 0);
  const hits = filterFilms(
    [...new Map(films.data?.pages.flatMap((p) => p.results).map((f) => [f.ref, f])).values()],
    genre,
    year,
    score,
  ).filter((f) => !seen.has(f.ref));
  const catalogue = useQuery({
    queryKey: ["search", "catalogue", userId],
    queryFn: sharedCatalogue,
    enabled:
      (!tab || tab === 6 || tab === 7) &&
      (!term || persons.isError || persons.data?.pages[0] === null),
    staleTime: 300000,
  });
  const localPeople = new Map<string, NonNullable<typeof catalogue.data>>();
  if (!term || persons.isError || persons.data?.pages[0] === null)
    for (const film of catalogue.data ?? []) {
      const names = [...(tab === 7 ? [] : film.cast), ...(tab === 6 ? [] : film.directors)];
      for (const name of new Set(names))
        if (!term || closeMatch(name, term))
          localPeople.set(name, [...(localPeople.get(name) ?? []), film]);
    }
  const people =
    persons.data?.pages
      .flatMap((p) => p?.items ?? [])
      .filter((p) => !tab || p.department === (tab === 6 ? "Acting" : "Directing")) ?? [];
  for (const p of people) localPeople.delete(p.name);
  const reviews = posts.data?.pages.flatMap((p) => p.items) ?? [];
  const tags = [
    ...new Set(
      reviews
        .filter((r) => !r.containsSpoilers)
        .flatMap((r) => r.body.match(/#[\p{L}\p{N}_]+/gu) ?? []),
    ),
  ].filter((s) => !term || closeMatch(s, term));
  const lists = prefs.lists.filter(
    (l) => !term || closeMatch(l.name, term) || l.films.some((f) => closeMatch(f.title, term)),
  );
  const discover = useServerFn(discoverLists);
  const shared = useInfiniteQuery({
    queryKey: ["profile", "showcase", "discovery", userId, term],
    queryFn: ({ pageParam }) => discover({ data: { term, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (p) => p.next,
    enabled: !!userId && (tab === 5 || tab === 0),
    staleTime: 0,
    retry: 1,
  });
  const publicLists = shared.data?.pages.flatMap((p) => p.items) ?? [];
  const more = (q: typeof films | typeof persons | typeof posts) =>
    q.isError && !q.isFetchNextPageError ? (
      <ErrorNote message={t("Search failed.")} onRetry={() => void q.refetch()} />
    ) : q.isPending ? (
      <CineLoading compact />
    ) : q.hasNextPage && !!tab && expanded ? (
      <More
        load={() => void q.fetchNextPage()}
        busy={q.isFetching}
        failed={q.isFetchNextPageError}
      />
    ) : null;
  const none = (
    <p className="text-sm text-muted-foreground">{tr ? "Sonuç bulunamadı." : "No results."}</p>
  );
  return (
    <div className="min-w-0 space-y-5">
      {(tab === 1 || tab === 8) && expanded && (
        <div className="flex flex-wrap gap-2 text-sm">
          <HideWatched />
          <ChoiceMenu
            icon="genre"
            aria-label={t("Genre")}

            value={genre}
            onValueChange={(choice) => setGenre(choice)}
          >
            <option value="">{t("All genres")}</option>
            {(tab === 8 ? seriesGenres : Object.values(TMDB_GENRES)).map((g) => (
              <option value={g} key={g}>
                {t(g)}
              </option>
            ))}
          </ChoiceMenu>
          <Input
            className="h-10 w-24 rounded-xl bg-card"
            placeholder={t("Year")}
            type="number"
            aria-label={t("Year")}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
          <ChoiceMenu
            icon="rating"

            aria-label={t("Minimum rating")}
            value={score}
            onValueChange={(choice) => setScore(+choice)}
          >
            <option value={0}>{t("All ratings")}</option>
            {[1, 2, 3, 3.5, 4, 4.5, 5].map((n) => (
              <option key={n} value={n}>
                ★ {n}+
              </option>
            ))}
          </ChoiceMenu>
        </div>
      )}
      {(tab < 2 || tab === 8) && (
        <>
          <div
            ref={grid}
            className="grid min-w-0 gap-x-3 gap-y-4"
            style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }}
          >
            {hits.slice(0, expanded ? undefined : previewCount).map((f) => (
              <div key={f.ref} className="group relative min-w-0">
                <QuickAdd film={f} />
                <Link to="/film/$ref" params={{ ref: f.ref }} className="min-w-0 text-sm">
                  <Poster filmRef={f.ref} src={f.posterUrl} title={f.title} />
                  <span className="mt-2 block truncate">
                    <FilmName filmRef={f.ref} title={f.title} />
                  </span>
                  <small>{f.year}</small>
                </Link>
              </div>
            ))}
          </div>
          {!hits.length && films.isSuccess && !films.hasNextPage && none}
          {more(films)}
          {!tab && (hits.length > previewCount || films.hasNextPage) && (
            <Button variant="outline" onClick={() => choose(1)}>
              {tr ? "Tüm filmleri göster" : "Show all films"}
            </Button>
          )}
        </>
      )}
      {tab === 0 && shows.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg">{tr ? "Diziler" : "Series"}</h3>
            <Button size="sm" variant="ghost" onClick={() => choose(8)}>
              {tr ? "Tüm dizileri göster" : "Show all series"}
            </Button>
          </div>
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))" }}
          >
            {shows.slice(0, columns).map((f) => (
              <div key={f.ref} className="group relative min-w-0">
                <QuickAdd film={f} />
                <Link to="/film/$ref" params={{ ref: f.ref }} className="block text-sm">
                  <Poster filmRef={f.ref} title={f.title} src={f.posterUrl} />
                  <FilmName filmRef={f.ref} title={f.title} />
                  <small>{f.year}</small>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
      {(!tab || tab === 2) && <People expanded={expanded} query={term.replace(/^@/, "")} />}
      {(!tab || tab === 6 || tab === 7) && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {people.slice(0, expanded ? undefined : tab ? 8 : 4).map((p) => (
              <Artist
                key={p.id}
                {...p}
                role={
                  p.department === "Directing"
                    ? "Director"
                    : p.department === "Acting" && tr
                      ? "Oyuncu"
                      : p.department
                }
              />
            ))}
          </div>
          {[...localPeople]
            .slice(0, expanded ? undefined : Math.max(0, 4 - people.length))
            .map(([name, items]) => (
              <Shelf title={name} key={name} items={items} />
            ))}
          {tab > 0 &&
            !localPeople.size &&
            !catalogue.isFetching &&
            !people.length &&
            persons.isSuccess &&
            none}
          {(!localPeople.size || !persons.isError) && more(persons)}
        </>
      )}
      {(!tab || tab === 5) && (
        <>
          {lists.slice(0, expanded ? undefined : 3).map((l) => (
            <Shelf key={l.name} title={l.name} items={l.films} />
          ))}
          {!!publicLists.length && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold">
                  {tr ? "Herkese açık listeler" : "Public lists"}
                </h3>
                {!expanded && (publicLists.length > 3 || shared.hasNextPage) && (
                  <button
                    className="rounded-full border px-3 py-2 text-xs"
                    onClick={() => choose(5)}
                  >
                    {tr ? "Hepsini göster" : "Show all"}
                  </button>
                )}
              </div>
              {publicLists.slice(0, expanded ? undefined : 3).map((l) => (
                <article
                  key={JSON.stringify([l.username, l.name])}
                  className="min-w-0 rounded-2xl border bg-card p-4 [&>section]:my-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/u/$username"
                      params={{ username: l.username }}
                      className="text-sm text-muted-foreground hover:text-foreground"
                    >
                      @{l.username}
                    </Link>
                    <SaveList list={l} author={l.username} />
                  </div>
                  <Shelf title={l.name} items={l.films} />
                </article>
              ))}
            </section>
          )}
          {shared.isPending ? (
            <CineLoading compact />
          ) : shared.isError && !shared.isFetchNextPageError ? (
            <ErrorNote message={t("Search failed.")} onRetry={() => void shared.refetch()} />
          ) : shared.hasNextPage && (expanded || !publicLists.length) ? (
            <More
              busy={shared.isFetching}
              failed={shared.isFetchNextPageError}
              load={() => void shared.fetchNextPage()}
            />
          ) : (
            tab === 5 && !lists.length && !publicLists.length && none
          )}
        </>
      )}
      {(!tab || tab === 4) && !!tags.length && (
        <div className="flex flex-wrap gap-2">
          {tags.slice(0, expanded ? undefined : 12).map((tag) => (
            <span key={tag} className="rounded-full bg-accent px-3 py-1 text-sm">
              {tag}
            </span>
          ))}
        </div>
      )}
      {(!tab || tab === 3 || tab === 4) && (
        <>
          <Posts
            preview={!expanded}
            filter={{ term: tab === 4 ? "#" + term.replace(/^#/, "") : term }}
          />
          {reviews.slice(0, expanded ? undefined : 3).map((r) => (
            <ReviewCard review={r} key={r.id} />
          ))}
          {tab > 0 && !reviews.length && posts.isSuccess && (
            <p className="text-xs text-muted-foreground">
              {tr ? "Eşleşen film incelemesi yok." : "No matching film reviews."}
            </p>
          )}
          {more(posts)}
        </>
      )}
    </div>
  );
}
