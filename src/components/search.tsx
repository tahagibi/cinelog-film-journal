import { useSeen } from "@/hooks/use-seen";
import { HideWatched, QuickAdd } from "./picks";
import { Posts } from "./posts";
import { useEffect, useState } from "react";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useSearchTerm } from "@/hooks/use-search-term";
import { searchArtists, searchFilms } from "@/lib/films.functions";
import { popularFilms, reviewPage, sharedCatalogue } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { closeMatch } from "@/lib/journal";
import { filterFilms } from "@/lib/discovery";
import { TMDB_GENRES } from "@/lib/discovery";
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
  const [open, setOpen] = useState(false);
  const href = useRouterState({ select: (s) => s.location.href });
  useEffect(() => setOpen(false), [href]);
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
        overlayClassName={compact ? "top-14" : ""}
        className={
          compact
            ? "top-14 translate-y-0 max-h-[calc(100dvh-3.5rem)] h-[calc(100dvh-3.5rem)] overflow-y-auto content-start max-w-3xl rounded-none sm:rounded-b-xl"
            : "max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none max-h-dvh overflow-y-auto content-start sm:max-h-[85dvh] sm:max-w-3xl"
        }
      >
        <DialogTitle>{title}</DialogTitle>
        <SearchBox close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
export function SearchBox({ close, initial = "" }: { close?: () => void; initial?: string }) {
  const { userId } = useMe();
  const { prefs, update } = useLibrary();
  const [value, setValue] = useState(initial);
  const q = useSearchTerm(value);
  const [tab, setTab] = useState(initial.startsWith("#") ? 4 : initial.startsWith("@") ? 2 : 0);
  const { lang } = useLang();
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
      ]
    : ["All", "Films", "People", "Posts", "Tags", "Lists", "Actors", "Directors"];
  const popular = useQuery({
    queryKey: ["reviews", "popularFilms", userId],
    queryFn: popularFilms,
    enabled: !!userId && !q,
  });
  function remember(term: string) {
    if (term.trim())
      update({
        history: [term.trim(), ...prefs.history.filter((s) => s !== term.trim())].slice(0, 8),
      });
  }
  function select(term: string) {
    setTab(term.startsWith("#") ? 4 : term.startsWith("@") ? 2 : 0);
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
            setValue(e.target.value);
            if (!e.target.value) setTab(0);
            else if (e.target.value.startsWith("@")) setTab(2);
            else if (e.target.value.startsWith("#")) setTab(4);
          }}
          placeholder={
            tr
              ? "Film, kullanıcı, oyuncu veya #etiket ara"
              : "Search films, people, actors or #tags"
          }
          aria-label={tr ? "CineLog’da ara" : "Search CineLog"}
        />
        <Button className="h-11" aria-label={tr ? "Ara" : "Search"}>
          <Search />
        </Button>
      </form>
      {!value.trim() ? (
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
          {!!popular.data?.length && (
            <div className="flex flex-wrap items-center gap-2">
              <small>{tr ? "Çok konuşulanlar" : "Most discussed"}</small>
              {popular.data.map((s) => (
                <button
                  className="max-w-full cursor-pointer truncate rounded-full border px-3 py-1 text-xs hover:bg-accent"
                  key={s}
                  onClick={() => select(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-1">
            {labels.map((l, i) => (
              <Button
                size="sm"
                key={l}
                aria-pressed={tab === i}
                variant={tab === i ? "default" : "ghost"}
                onClick={() => {
                  setTab(i);
                  remember(value);
                }}
              >
                {l}
              </Button>
            ))}
          </div>
          {q === value.trim() ? (
            <div
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) {
                  remember(q);
                  close?.();
                }
              }}
            >
              <Results key={q + ":" + tab} term={q} tab={tab} choose={setTab} />
            </div>
          ) : (
            <p>…</p>
          )}
        </>
      )}
    </div>
  );
}
function Results({
  term,
  tab,
  choose,
}: {
  term: string;
  tab: number;
  choose: (tab: number) => void;
}) {
  const { prefs } = useLibrary();
  const { t, lang } = useLang();
  const tr = lang === "tr";
  const { userId } = useMe();
  const movies = useServerFn(searchFilms),
    artists = useServerFn(searchArtists);
  const films = useInfiniteQuery({
    queryKey: ["discovery", userId, term, "Trending", lang],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      movies({
        data: {
          q: term,
          page: pageParam,
          category: "Trending",
          language: lang === "tr" ? "tr-TR" : "en-US",
        },
      }),
    getNextPageParam: (p, all) => (p.more ? all.length + 1 : undefined),
    enabled: tab < 2,
  });
  const persons = useInfiniteQuery({
    queryKey: ["artists", term, lang],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      artists({ data: { query: term, language: tr ? "tr-TR" : "en-US", page: pageParam } }),
    getNextPageParam: (p, all) => (p?.more ? all.length + 1 : undefined),
    enabled: !tab || tab >= 6,
  });
  const posts = useInfiniteQuery({
    queryKey: ["reviews", "search", userId, term, tab],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      reviewPage({ term: tab === 4 ? "#" + term.replace(/^#/, "") : term }, pageParam),
    getNextPageParam: (p, all) => (p.more ? all.length : undefined),
    enabled: !tab || tab === 3 || tab === 4,
  });
  const [genre, setGenre] = useState(""),
    [year, setYear] = useState(""),
    [score, setScore] = useState(0);
  const seen = useSeen();
  const hits = filterFilms(
    films.data?.pages.flatMap((p) => p.results) ?? [],
    genre,
    year,
    score,
  ).filter((f) => !seen.has(f.ref));
  const catalogue = useQuery({
    queryKey: ["search", "catalogue", userId],
    queryFn: sharedCatalogue,
    enabled: (!tab || tab >= 6) && (persons.isError || persons.data?.pages[0] === null),
    staleTime: 300000,
  });
  const localPeople = new Map<string, NonNullable<typeof catalogue.data>>();
  if (persons.isError || persons.data?.pages[0] === null)
    for (const film of catalogue.data ?? []) {
      const names = [...(tab === 7 ? [] : film.cast), ...(tab === 6 ? [] : film.directors)];
      for (const name of new Set(names))
        if (closeMatch(name, term)) localPeople.set(name, [...(localPeople.get(name) ?? []), film]);
    }
  const people =
    persons.data?.pages
      .flatMap((p) => p?.items ?? [])
      .filter((p) => !tab || p.department === (tab === 6 ? "Acting" : "Directing")) ?? [];
  const reviews = posts.data?.pages.flatMap((p) => p.items) ?? [];
  const tags = [
    ...new Set(
      reviews
        .filter((r) => !r.containsSpoilers)
        .flatMap((r) => r.body.match(/#[\p{L}\p{N}_]+/gu) ?? []),
    ),
  ].filter((s) => closeMatch(s, term));
  const lists = prefs.lists.filter((l) => closeMatch(l.name, term));
  const more = (q: typeof films | typeof persons | typeof posts) =>
    q.isError ? (
      <ErrorNote message={t("Search failed.")} onRetry={() => void q.refetch()} />
    ) : q.isPending ? (
      <p>{t("Loading")}…</p>
    ) : q.hasNextPage && !!tab ? (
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
      {tab === 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <HideWatched />
          <select
            aria-label={t("Genre")}
            className="rounded border bg-card p-2"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
          >
            <option value="">{t("All genres")}</option>
            {Object.values(TMDB_GENRES).map((g) => (
              <option value={g} key={g}>
                {t(g)}
              </option>
            ))}
          </select>
          <Input
            className="w-24"
            placeholder={t("Year")}
            type="number"
            aria-label={t("Year")}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
          <select
            className="rounded border bg-card p-2"
            aria-label={t("Minimum rating")}
            value={score}
            onChange={(e) => setScore(+e.target.value)}
          >
            <option value={0}>{t("All ratings")}</option>
            {[1, 2, 3, 3.5, 4, 4.5, 5].map((n) => (
              <option key={n} value={n}>
                ★ {n}+
              </option>
            ))}
          </select>
        </div>
      )}
      {tab < 2 && (
        <>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {hits.slice(0, tab ? undefined : 5).map((f) => (
              <div key={f.ref} className="group relative min-w-0">
                <QuickAdd film={f} />
                <Link to="/film/$ref" params={{ ref: f.ref }} className="min-w-0 text-sm">
                  <Poster src={f.posterUrl} title={f.title} />
                  <span className="mt-2 block truncate">{f.title}</span>
                  <small>{f.year}</small>
                </Link>
              </div>
            ))}
          </div>
          {!hits.length && films.isSuccess && none}
          {more(films)}
          {!tab && hits.length > 5 && (
            <Button variant="outline" onClick={() => choose(1)}>
              {tr ? "Tüm filmleri göster" : "Show all films"}
            </Button>
          )}
        </>
      )}
      {(!tab || tab === 2) && <People query={term.replace(/^@/, "")} />}
      {(!tab || tab >= 6) && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {people.slice(0, tab ? undefined : 4).map((p) => (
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
          {[...localPeople].slice(0, tab ? undefined : 4).map(([name, items]) => (
            <Shelf title={name} key={name} items={items} />
          ))}
          {tab > 0 &&
            !localPeople.size &&
            !catalogue.isFetching &&
            !people.length &&
            persons.isSuccess &&
            none}
          {!localPeople.size && more(persons)}
        </>
      )}
      {(!tab || tab === 5) && (
        <>
          {lists.map((l) => (
            <Shelf key={l.name} title={l.name} items={l.films} />
          ))}
          {tab === 5 && !lists.length && none}
        </>
      )}
      {(!tab || tab === 4) && !!tags.length && (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span key={tag} className="rounded-full bg-accent px-3 py-1 text-sm">
              {tag}
            </span>
          ))}
        </div>
      )}
      {(!tab || tab === 3 || tab === 4) && (
        <>
          <Posts filter={{ term: tab === 4 ? "#" + term.replace(/^#/, "") : term }} />
          {reviews.slice(0, tab ? undefined : 3).map((r) => (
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
