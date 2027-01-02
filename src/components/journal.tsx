import { datesFor, replaceDates } from "@/lib/viewing-dates";
import { WatchlistPick } from "./watchlist-pick";
import { QuickAdd } from "./picks";
import { TitleContext } from "@/hooks/use-film-names";
import { useContext } from "react";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { displayDate } from "@/lib/display-date";
import { FilmName } from "@/components/film-name";
import { LibraryTransfer } from "./library-transfer";
import { Calendar, Goal } from "./diary";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { filterLibrary } from "@/lib/journal";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useLang } from "@/lib/i18n";
import { watchedHistory, saveUserFilm } from "@/lib/api";
import { pageNumbers, size } from "@/lib/journal";
import { Button } from "./ui/button";
import { Poster } from "./poster";
import { Stars } from "./stars";
import { EmptyState, ErrorNote, POSTER_GRID, PosterRowSkeleton } from "./states";
import type { FilmLite } from "@/lib/types";

export function More({ load, busy, failed }: { load: () => void; busy: boolean; failed: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { t } = useLang();
  useEffect(() => {
    const el = ref.current;
    if (!el || busy || failed || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [load, busy, failed]);
  return (
    <Button
      ref={ref}
      variant="outline"
      className="mx-auto my-4 flex"
      disabled={busy}
      onClick={load}
    >
      {t(failed ? "Try again" : busy ? "Loading" : "Load more")}
    </Button>
  );
}

export function Pager({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (n: number) => void;
}) {
  const { lang } = useLang();
  const nums = pageNumbers(page, count);
  return (
    <nav className="my-5 flex flex-wrap items-center justify-center gap-1 text-sm">
      <span className="mr-auto text-muted-foreground">
        {count} {lang === "tr" ? "film" : "films"}
      </span>
      <Button
        variant="ghost"
        aria-label={lang === "tr" ? "Önceki" : "Previous"}
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        ‹
      </Button>
      {nums.map((n, i) => (
        <span key={n}>
          {i > 0 && n - nums[i - 1]! > 1 ? " … " : ""}
          <Button
            size="sm"
            aria-current={n === page ? "page" : undefined}
            variant={page === n ? "default" : "ghost"}
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        </span>
      ))}
      <Button
        variant="ghost"
        aria-label={lang === "tr" ? "Sonraki" : "Next"}
        disabled={page * size >= count}
        onClick={() => onChange(page + 1)}
      >
        ›
      </Button>
    </nav>
  );
}
export function LibraryGrid({ user, watchlist = false }: { user: string; watchlist?: boolean }) {
  const { t, lang } = useLang(),
    tr = lang === "tr";
  const { userId } = useMe(),
    mine = userId === user;
  const { prefs, update } = useLibrary();
  const [selecting, setSelecting] = useState(false),
    [selected, setSelected] = useState<string[]>([]);
  const qc = useQueryClient();
  const viewKey = ["library-state", userId, user, watchlist];
  const prior = qc.getQueryData<{
    page: number;
    term: string;
    genre: string;
    year: string;
    sort: string;
    score: number;
  }>(viewKey);
  const [page, setPage] = useEntryState("journal.page", prior?.page ?? 1),
    [term, setTerm] = useEntryState("journal.term", prior?.term ?? ""),
    [genre, setGenre] = useEntryState("journal.genre", prior?.genre ?? ""),
    [year, setYear] = useEntryState("journal.year", prior?.year ?? ""),
    [sort, setSort] = useEntryState("journal.sort", prior?.sort ?? "recent"),
    [score, setScore] = useEntryState("journal.score", prior?.score ?? 0),
    [pending, setPending] = useState(false);
  useEffect(() => {
    qc.setQueryData(["library-state", userId, user, watchlist], {
      page,
      term,
      genre,
      year,
      sort,
      score,
    });
  }, [qc, userId, user, watchlist, page, term, genre, year, sort, score]);
  const top = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: [watchlist ? "watchlist" : "vault", "history", userId, user],
    queryFn: () => watchedHistory(user, watchlist),
    enabled: !!userId,
  });
  const rows = q.data ?? [];
  const lookup = useContext(TitleContext);
  const searching = !!term.trim();
  const [aliases, setAliases] = useState<Map<string, string>>(new Map());
  const [loadingTitles, setLoadingTitles] = useState(false);
  useEffect(() => {
    if (!lookup || !searching || !q.data?.length) {
      setLoadingTitles(false);
      return;
    }
    let active = true;
    const entries = q.data;
    setLoadingTitles(true);
    const timer = setTimeout(async () => {
      const names = new Map<string, string>();
      for (let i = 0; i < entries.length && active; i += 6) {
        await Promise.all(
          entries.slice(i, i + 6).map(async ({ film }) => {
            const item = await lookup(film.ref);
            if (item)
              names.set(
                film.ref,
                [item.primary, item.secondary, item.original].filter(Boolean).join(" "),
              );
          }),
        );
        if (active) setAliases(new Map(names));
      }
      if (active) setLoadingTitles(false);
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [lookup, searching, q.data]);
  const items = filterLibrary(rows, term, genre, sort, score, year, aliases);
  const count = items.length;
  const invalidate = () =>
    Promise.all(
      ["vault", "watchlist", "user-film", "stats", "recs", "audience"].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
  async function remove(row: (typeof rows)[number]) {
    if (!mine || pending) return;
    setPending(true);
    try {
      const id = row.film.ref;
      await saveUserFilm(
        user,
        id,
        watchlist ? { on_watchlist: false } : { watched: false, watched_on: null, rating: null },
      );
      const oldDates = prefs.rewatches[id];
      if (!watchlist && oldDates?.length) update(replaceDates(id));
      await invalidate();
      toast(row.film.title + (tr ? " kaldırıldı" : " removed"), {
        duration: 8000,
        action: {
          label: tr ? "Geri al" : "Undo",
          onClick: () => {
            void saveUserFilm(
              user,
              id,
              watchlist
                ? { on_watchlist: true }
                : { watched: true, watched_on: row.watchedOn, rating: row.rating },
            )
              .then(() => {
                if (!watchlist && oldDates?.length) update(replaceDates(id, oldDates));
                return invalidate();
              })
              .catch(() => toast.error(t("Could not save that.")));
          },
        },
      });
    } catch {
      toast.error(t("Could not save that."));
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    if (q.data && page > 1 && (page - 1) * size >= count)
      setPage(Math.max(1, Math.ceil(count / size)));
  }, [count, page, q.data, setPage]);
  const pager = (
    <Pager
      page={page}
      count={count ?? 0}
      onChange={(n) => {
        setPage(n);
        top.current?.scrollIntoView({ block: "start" });
      }}
    />
  );
  return (
    <div ref={top} className="scroll-mt-16">
      {mine && q.data && (
        <>
          <LibraryTransfer user={user} watchlist={watchlist} rows={items} refresh={invalidate} />
          {!!count && (
            <div className="flex flex-wrap items-center gap-2 mb-4 text-sm">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelecting(!selecting);
                  setSelected([]);
                }}
              >
                {selecting ? (tr ? "İptal" : "Cancel") : tr ? "Toplu seçim" : "Select films"}
              </Button>
              {selecting && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSelected([
                        ...new Set([
                          ...selected,
                          ...items.slice((page - 1) * size, page * size).map((r) => r.film.ref),
                        ]),
                      ])
                    }
                  >
                    {tr ? "Sayfayı seç" : "Select page"}
                  </Button>
                  <span>
                    {selected.length} {tr ? "seçildi" : "selected"}
                  </span>
                  {prefs.lists.length > 0 ? (
                    <ChoiceMenu
                      aria-label={tr ? "Listeye ekle" : "Add to list"}
                      value=""
                      disabled={!selected.length}
                      onValueChange={(choice) => {
                        const name = choice;
                        if (!name) return;
                        if (
                          update((current) => ({
                            lists: current.lists.map((l) =>
                              l.name !== name
                                ? l
                                : {
                                    ...l,
                                    films: [
                                      ...l.films,
                                      ...rows
                                        .filter(
                                          (r) =>
                                            selected.includes(r.film.ref) &&
                                            !l.films.some((f) => f.ref === r.film.ref),
                                        )
                                        .map(({ film: { ref, title, year, posterUrl } }) => ({
                                          ref,
                                          title,
                                          year,
                                          posterUrl,
                                        })),
                                    ],
                                  },
                            ),
                          }))
                        ) {
                          setSelected([]);
                          toast.success(tr ? "Liste güncellendi" : "List updated");
                        }
                      }}
                    >
                      <option value="">{tr ? "Listeye ekle" : "Add to list"}</option>
                      {prefs.lists.map((l) => (
                        <option key={l.name}>{l.name}</option>
                      ))}
                    </ChoiceMenu>
                  ) : null}
                  <Button
                    size="sm"
                    disabled={pending || !selected.length}
                    onClick={async () => {
                      if (
                        watchlist &&
                        !confirm(
                          tr
                            ? "Seçilenler izleme listesinden kaldırılsın mı?"
                            : "Remove selected films from watchlist?",
                        )
                      )
                        return;
                      setPending(true);
                      const failed: string[] = [];
                      for (const id of selected) {
                        try {
                          await saveUserFilm(user, id, { on_watchlist: !watchlist });
                        } catch {
                          failed.push(id);
                        }
                      }
                      await invalidate();
                      setSelected(failed);
                      setPending(false);
                      if (failed.length)
                        toast.error(
                          tr ? "Kaydedilemeyenler seçili kaldı." : "Failed items remain selected.",
                        );
                      else toast.success(tr ? "İzleme listesi güncellendi" : "Watchlist updated");
                    }}
                  >
                    {watchlist
                      ? tr
                        ? "Listeden çıkar"
                        : "Remove from watchlist"
                      : tr
                        ? "İzleme listesine ekle"
                        : "Add to watchlist"}
                  </Button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {mine && !watchlist && q.data && (
        <>
          <Goal rows={rows} year={new Date().getFullYear()} />
          <Calendar rows={rows} />
        </>
      )}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3" onChange={() => setPage(1)}>
        <input
          type="search"
          value={term}
          className="col-span-2 min-w-0 rounded-xl border bg-card p-2 text-sm"
          placeholder={
            tr ? "Türkçe veya orijinal ad, oyuncu, yönetmen" : "Search title, cast or director"
          }
          aria-label={tr ? "Ara" : "Search"}
          onChange={(e) => setTerm(e.target.value)}
        />
        <ChoiceMenu
          aria-label={tr ? "Sırala" : "Sort"}
          value={sort}
          onValueChange={(choice) => {
            setPage(1);
            setSort(choice);
          }}
        >
          {["recent", "old", "name", "score", "year"].map((v, i) => (
            <option key={v} value={v}>
              {
                (tr
                  ? ["En yeni kayıt", "En eski kayıt", "Ada göre", "Puan", "Yapım yılı"]
                  : ["Newest first", "Oldest first", "Title", "Rating", "Release year"])[i]
              }
            </option>
          ))}
        </ChoiceMenu>
        <ChoiceMenu
          icon="genre"

          aria-label={t("Genre")}
          value={genre}
          onValueChange={(choice) => {
            setPage(1);
            setGenre(choice);
          }}
        >
          <option value="">{t("All genres")}</option>
          {[...new Set(rows.flatMap((r) => r.film.genres))].sort().map((g) => (
            <option key={g} value={g}>
              {t(g)}
            </option>
          ))}
        </ChoiceMenu>
        <ChoiceMenu
          aria-label={t("Year")}
          value={year}
          onValueChange={(choice) => {
            setPage(1);
            setYear(choice);
          }}
        >
          <option value="">{t("All years")}</option>
          {[...new Set(rows.flatMap((r) => (r.film.year ? [r.film.year] : [])))]
            .sort((a, b) => b - a)
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </ChoiceMenu>
        <ChoiceMenu
          icon="rating"

          aria-label={t("Minimum rating")}
          value={score}
          onValueChange={(choice) => {
            setPage(1);
            setScore(Number(choice));
          }}
        >
          <option value={0}>{t("All ratings")}</option>
          {[1, 2, 3, 3.5, 4, 4.5, 5].map((n) => (
            <option key={n} value={n}>
              ★ {n}+
            </option>
          ))}
        </ChoiceMenu>
        {(term || year || genre || score > 0) && (
          <Button
            variant="ghost"
            onClick={() => {
              setTerm("");
              setYear("");
              setGenre("");
              setScore(0);
              setPage(1);
            }}
          >
            {t("Clear filters")}
          </Button>
        )}
      </div>
      {mine && watchlist && q.data && <WatchlistPick rows={items} />}
      {loadingTitles && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          {tr ? "Diğer film adları aranıyor…" : "Searching alternative titles…"}
        </p>
      )}
      {q.isError ? (
        <ErrorNote message={t("Could not load these films.")} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <PosterRowSkeleton count={6} className={POSTER_GRID} />
      ) : !count && loadingTitles ? null : !count ? (
        <EmptyState
          title={t(
            rows.length
              ? "No films found"
              : watchlist
                ? "Nothing on your watchlist"
                : "Nothing logged yet.",
          )}
        />
      ) : (
        <>
          {pager}
          <ul className={POSTER_GRID}>
            {items.slice((page - 1) * size, page * size).map((row) => {
              const { film, rating } = row;
              return (
                <li key={film.ref} className="group relative min-w-0">
                  {!selecting && <QuickAdd film={film} />}
                  {mine && selecting && (
                    <label className="flex gap-2 items-center mb-2 text-sm">
                      <input
                        type="checkbox"
                        disabled={pending}
                        checked={selected.includes(film.ref)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, film.ref]
                              : selected.filter((id) => id !== film.ref),
                          )
                        }
                      />
                      {tr ? "Seç" : "Select"}
                    </label>
                  )}
                  <Link to="/film/$ref" params={{ ref: film.ref }}>
                    <Poster filmRef={film.ref} title={film.title} src={film.posterUrl} />
                    <span className="mt-2 block truncate text-sm">
                      <FilmName filmRef={film.ref} title={film.title} />
                    </span>
                    {rating !== null && <Stars value={rating} className="text-xs" />}
                  </Link>
                  {!watchlist && (
                    <p className="text-xs text-muted-foreground">
                      {row.watchedOn && displayDate(row.watchedOn, tr, "full")}
                      {mine && datesFor(row.watchedOn, prefs.rewatches[film.ref]).length
                        ? " · ×" + (1 + datesFor(row.watchedOn, prefs.rewatches[film.ref]).length)
                        : ""}
                    </p>
                  )}
                  {mine && !selecting && (
                    <button
                      className="mt-2 text-xs text-muted-foreground hover:underline"
                      disabled={pending}
                      onClick={() => void remove(row)}
                    >
                      {tr ? "Kaldır" : "Remove"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {count > size && pager}
        </>
      )}
    </div>
  );
}
export function Shelf({ title, items }: { title: string; items: FilmLite[] }) {
  if (!items.length) return null;
  return (
    <section className="my-8 min-w-0">
      <h2 className="mb-4 font-display text-xl font-semibold">{title}</h2>
      <ul data-resume={"shelf-" + title} className="flex snap-x gap-4 overflow-x-auto pb-3">
        {items.map((f) => (
          <li key={f.ref} className="group relative w-28 shrink-0 snap-start sm:w-36">
            <QuickAdd film={f} />
            <Link to="/film/$ref" params={{ ref: f.ref }}>
              <Poster filmRef={f.ref} title={f.title} src={f.posterUrl} />
              <span className="mt-2 block truncate text-sm">
                <FilmName filmRef={f.ref} title={f.title} />
              </span>
              <span className="text-xs text-muted-foreground">{f.year}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
