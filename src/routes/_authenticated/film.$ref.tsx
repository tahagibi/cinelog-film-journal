import { datesFor, replaceDates } from "@/lib/viewing-dates";
import { ReleaseReminderControl } from "@/components/release-reminders";
import { CineLoading } from "@/components/cine-loading";
import { ResumeDetails } from "@/components/resume-details";
import { useEntryState } from "@/hooks/use-entry-state";
import { DatePicker } from "@/components/date-picker";
import { getShowcase } from "@/lib/text-posts.functions";
import { FilmName } from "@/components/film-name";
import { Rewatch } from "@/components/diary";
import { useFollowLinks } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { Link } from "@tanstack/react-router";
import { Check, Plus, PenLine, LockKeyhole } from "lucide-react";
import { SendFilm } from "@/components/messages";
import { Audience, Credits } from "@/components/cinema";
import { FilmActions } from "@/components/collections";
import { More, Shelf } from "@/components/journal";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Page } from "@/components/app-shell";
import { Poster } from "@/components/poster";
import { ReviewCard } from "@/components/review-card";
import { ReviewComposer } from "@/components/review-composer";
import { StarInput } from "@/components/stars";
import { EmptyState, ErrorNote } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import { getNote, getUserFilm, reviewPage, saveNote, saveUserFilm } from "@/lib/api";
import { ensureFilm, getFilm, getExtras, getSimilarFilms } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/film/$ref")({
  head: () => pageHead("Film", "CineLog"),
  component: function FilmRoute() {
    const { ref } = Route.useParams();
    return <FilmPage key={ref} filmRef={ref} />;
  },
});

function FilmPage({ filmRef }: { filmRef: string }) {
  const { userId } = useMe();
  const { t, lang } = useLang();
  const tr = lang === "tr";
  const extraFn = useServerFn(getExtras);
  const { prefs, update } = useLibrary();
  const [circle, setCircle] = useEntryState("film.$ref.circle", false);
  const links = useFollowLinks();
  const friends =
    links.data?.filter((l) => l.status === "accepted").map((l) => l.following_id) ?? [];
  const [popular, setPopular] = useEntryState("film.$ref.popular", false);
  const extra = useQuery({
    queryKey: ["extras", filmRef, lang],
    queryFn: () => extraFn({ data: { ref: filmRef, language: tr ? "tr-TR" : "en-US" } }),
    staleTime: 300000,
  });
  const loadSimilar = useServerFn(getSimilarFilms);
  const related = useQuery({
    queryKey: ["similar-films", filmRef],
    queryFn: () => loadSimilar({ data: { ref: filmRef } }),
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const info = extra.data?.details ?? null;
  const qc = useQueryClient();
  const getFn = useServerFn(getFilm);
  const ensureFn = useServerFn(ensureFilm);
  const [writing, setWriting] = useState(false);
  const [draftNote, setNote] = useState<string | null>(null);

  const film = useQuery({
    queryKey: ["film", filmRef],
    queryFn: () => getFn({ data: { ref: filmRef } }),
  });
  useEffect(() => {
    const f = film.data;
    if (!f || !userId) return;
    const item = { ref: f.ref, title: f.title, posterUrl: f.posterUrl, year: f.year };
    if (prefs.recent[0]?.ref !== f.ref)
      update({
        recent: [item, ...prefs.recent.filter((r) => r.ref !== f.ref && r.ref !== filmRef)].slice(
          0,
          16,
        ),
      });
    // Record a visit only when the film or account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film.data?.ref, userId]);
  const id = film.data?.id ?? null;
  const on = !!userId && !!id;
  const log = useQuery({
    queryKey: ["user-film", id, userId],
    queryFn: () => getUserFilm(userId!, id!),
    enabled: on,
  });
  const savedNote = useQuery({
    queryKey: ["note", id, userId],
    queryFn: () => getNote(userId!, id!),
    enabled: on,
  });
  const reviews = useInfiniteQuery({
    queryKey: ["reviews", "film", id, userId, popular, circle, circle ? friends.join(",") : ""],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      circle && !friends.length
        ? Promise.resolve({ items: [], more: false })
        : reviewPage({ film: id!, popular, ...(circle ? { circle: friends } : {}) }, pageParam),
    getNextPageParam: (last, pages) => (last.more ? pages.length : undefined),
    enabled: on,
  });
  const own = useQuery({
    queryKey: ["reviews", "mine", id, userId],
    queryFn: () => reviewPage({ film: id!, author: userId! }, 0),
    enabled: on,
  });
  const note = draftNote ?? savedNote.data ?? "";
  const [actionsOpen, setActionsOpen] = useState(false);
  const fetchShowcase = useServerFn(getShowcase);
  const needShared =
    !prefs.favorites.length && !prefs.profileFields?.includes("favorites") && !!userId;
  const shared = useQuery({
    queryKey: ["profile", "showcase", userId, userId],
    queryFn: () => fetchShowcase({ data: userId! }),
    enabled: actionsOpen && needShared,
    retry: 1,
    gcTime: 0,
  });
  const getFilmId = async () => {
    if (id) return id;
    const saved = (await ensureFn({ data: { ref: filmRef } })).id;
    qc.setQueryData<typeof film.data>(["film", filmRef], (current) =>
      current ? { ...current, id: saved, ref: saved, tmdbRef: filmRef } : current,
    );
    return saved;
  };
  const refresh = () =>
    Promise.all(
      [
        "film",
        "artist",
        "audience",
        "user-film",
        "note",
        "vault",
        "watchlist",
        "stats",
        "recs",
      ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
    );
  const save = useMutation({
    mutationFn: async (patch: Parameters<typeof saveUserFilm>[2]) =>
      saveUserFilm(userId!, await getFilmId(), patch),
    onSuccess: refresh,
    onError: (e) => toast.error(t(e.message)),
  });
  const keepNote = useMutation({
    mutationFn: async (value: string) => {
      const filmId = await getFilmId();
      await saveNote(userId!, filmId, value);
      return filmId;
    },
    onSuccess: async (filmId, value) => {
      qc.setQueryData(["note", filmId, userId], value.trim() ? value : "");
      if (!id) await qc.invalidateQueries({ queryKey: ["film", filmRef] });
      setNote((current) => (current === value ? null : current));
      void qc.invalidateQueries({ queryKey: ["vault"] });
    },
    onError: (e) => toast.error(t(e.message)),
  });
  const { mutate: storeNote, isPending: saving, isError: failed } = keepNote;
  const ready = !!userId && (!id || savedNote.isSuccess);
  useEffect(() => {
    if (!ready || saving || failed || draftNote === null || !draftNote.trim()) return;
    const timer = setTimeout(() => storeNote(draftNote), 950);
    return () => clearTimeout(timer);
  }, [ready, saving, failed, draftNote, storeNote]);

  if (film.isError)
    return (
      <Page title="Film">
        <ErrorNote
          message={t("This film could not be loaded.")}
          onRetry={() => void film.refetch()}
        />
      </Page>
    );
  if (film.isPending) return <CineLoading inline />;
  const f = film.data;
  if (!f)
    return (
      <Page title="Film">
        <EmptyState title={t("Film not found")} />
      </Page>
    );

  const watched = log.data?.watched ?? false;
  const listed = log.data?.on_watchlist ?? false;
  const today = new Date().toLocaleDateString("sv"); // local YYYY-MM-DD
  const busy = !userId || save.isPending || (!!id && !log.isSuccess);
  function removeWithUndo(list: boolean) {
    if (!id || !userId || !log.data) return;
    const original = log.data;
    save.mutate(
      list ? { on_watchlist: false } : { watched: false, watched_on: null, rating: null },
      {
        onSuccess: () => {
          if (!list && prefs.rewatches[id]?.length) update(replaceDates(id));
          return toast(
            list
              ? tr
                ? "İzleme listesinden kaldırıldı"
                : "Removed from watchlist"
              : tr
                ? "Arşivden kaldırıldı"
                : "Removed from vault",
            {
              duration: 8000,
              action: {
                label: tr ? "Geri al" : "Undo",
                onClick: () => {
                  void saveUserFilm(
                    userId,
                    id,
                    list
                      ? { on_watchlist: true }
                      : { watched: true, watched_on: original.watched_on, rating: original.rating },
                  )
                    .then(() => {
                      if (!list && prefs.rewatches[id]?.length)
                        update(replaceDates(id, prefs.rewatches[id]));
                      return refresh();
                    })
                    .catch(() => toast.error(t("Could not save that.")));
                },
              },
            },
          );
        },
      },
    );
  }
  const mine = own.data?.items[0];
  const series = (f.tmdbRef ?? filmRef).startsWith("tmdb-tv-");
  const title = info?.title || f.title;
  const similar = related.data?.map((item) => (tr ? { ...item, title: item.trTitle } : item)) ?? [];

  return (
    <Page title={<FilmName filmRef={filmRef} title={title} heading />}>
      {info?.backdrop && (
        <div className="relative mb-6 aspect-[3/1] overflow-hidden rounded-xl">
          <img alt="" className="size-full object-cover" src={info.backdrop} />
          <div className="absolute inset-0 bg-linear-to-t from-background via-transparent to-transparent" />
        </div>
      )}
      {extra.isError && (
        <ErrorNote
          message={tr ? "Ek bilgiler yüklenemedi." : "Extra details unavailable."}
          onRetry={() => void extra.refetch()}
        />
      )}
      <div className="grid gap-8 sm:grid-cols-[minmax(180px,28%)_minmax(0,1fr)]">
        <Poster
          filmRef={filmRef}
          src={f.posterUrl}
          title={f.title}
          priority
          className="mx-auto w-48 self-start sm:w-full"
        />
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {[
              series ? (tr ? "Dizi" : "Series") : null,
              f.year,
              info?.seasons
                ? info.seasons + (tr ? " sezon" : info.seasons === 1 ? " season" : " seasons")
                : null,
              info?.episodes ? info.episodes + (tr ? " bölüm" : " episodes") : null,
              f.runtime ? f.runtime + (tr ? " dk" : " min") : null,
              ...(info?.countries ?? []).map((c) =>
                new Intl.DisplayNames([lang], { type: "region" }).of(c),
              ),
              info?.certification ? "TR · " + info.certification : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            {f.genres.map((g) => (
              <Link
                key={g}
                to="/discover"
                search={{ genre: g, ...(series ? { series: true } : {}) }}
                className="rounded-full border px-3 py-1 hover:bg-accent"
              >
                {t(g)}
              </Link>
            ))}
          </div>
          <p className="max-w-prose text-soft">{info?.overview || f.overview}</p>
          {!info?.people.length && f.directors.length > 0 ? (
            <p className="text-sm">
              {series ? (tr ? "Yaratıcı" : "Created by") : t("Directed by")}:{" "}
              {f.directors.join(", ")}
            </p>
          ) : null}
          {!info?.people.length && f.cast.length > 0 ? (
            <p className="text-sm">
              {t("Cast")}: {f.cast.join(", ")}
            </p>
          ) : null}
          {!series && info?.movieId && (
            <ReleaseReminderControl id={info.movieId} release={info.turkeyRelease} />
          )}
          {log.isError && (
            <ErrorNote
              message={
                tr ? "İzleme bilgileri yüklenemedi." : "Could not load your viewing history."
              }
              onRetry={() => void log.refetch()}
            />
          )}
          {own.isError && (
            <ErrorNote message={t("Could not load reviews.")} onRetry={() => void own.refetch()} />
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy}
              variant={watched ? "secondary" : "default"}
              aria-pressed={watched}
              onClick={() => {
                if (!watched)
                  save.mutate({ watched: true, watched_on: today, on_watchlist: false });
                else removeWithUndo(false);
              }}
            >
              {watched ? <Check /> : <Plus />}
              {t(watched ? "Watched" : "Mark as watched")}
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              aria-pressed={listed}
              onClick={() => (listed ? removeWithUndo(true) : save.mutate({ on_watchlist: true }))}
            >
              {listed ? <Check /> : <Plus />}
              {t(listed ? "On watchlist" : "Add to watchlist")}
            </Button>
            <Button
              variant="outline"
              disabled={!userId || (!!id && !own.isSuccess)}
              onClick={() => setWriting(true)}
            >
              <PenLine />
              {t(mine ? "Edit your review" : "Write a review")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <FilmActions
              film={{ ...f, title }}
              resolve={getFilmId}
              onOpenChange={setActionsOpen}
              sharedFavorites={needShared ? (shared.data?.favorites ?? []) : []}
              loading={needShared && (shared.isPending || shared.isFetching)}
              retry={needShared && shared.isError ? () => void shared.refetch() : undefined}
            />
            <SendFilm film={{ ...f, title }} />
          </div>
          {watched && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>{tr ? "İzleme tarihi" : "Date watched"}</span>
              <DatePicker
                label={tr ? "İzleme tarihi" : "Date watched"}
                disabled={busy}
                max={
                  id
                    ? [...datesFor(log.data?.watched_on, prefs.rewatches[id]), today].sort()[0]
                    : today
                }
                value={log.data?.watched_on ?? ""}
                onChange={(v) => save.mutate({ watched_on: v })}
              />
            </div>
          )}
          <div>
            <p className="text-sm font-medium">{t("Your rating")}</p>
            <StarInput
              half
              disabled={busy}
              label={t("Your rating")}
              className="text-3xl"
              value={log.data?.rating == null ? null : Number(log.data.rating)}
              onChange={(v) =>
                save.mutate(
                  v === null
                    ? { rating: null }
                    : {
                        rating: v,
                        watched: true,
                        watched_on: log.data?.watched_on ?? today,
                        on_watchlist: false,
                      },
                )
              }
            />
          </div>
          {watched && id && (
            <Rewatch
              key={id}
              id={id}
              first={log.data?.watched_on ?? log.data?.created_at.slice(0, 10) ?? today}
            />
          )}
          <ResumeDetails resumeId="note" className="space-y-3 rounded-xl border bg-card px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">
              <LockKeyhole className="inline size-4 mr-2" />
              {t("Private note")}
              <span className="ml-3 text-xs text-muted-foreground" role="status">
                {saving
                  ? tr
                    ? "Kaydediliyor…"
                    : "Saving…"
                  : failed || draftNote !== null
                    ? tr
                      ? "Kaydedilmedi"
                      : "Unsaved"
                    : keepNote.isSuccess
                      ? t("Note saved")
                      : note
                        ? tr
                          ? "Notu göster"
                          : "Show note"
                        : ""}
              </span>
            </summary>
            {savedNote.isError && (
              <ErrorNote
                message={tr ? "Özel not yüklenemedi." : "Could not load private note."}
                onRetry={() => void savedNote.refetch()}
              />
            )}
            <Textarea
              disabled={!ready}
              aria-label={t("Private note")}
              id="note"
              rows={4}
              maxLength={10000}
              value={note}
              onChange={(e) => {
                if (failed) keepNote.reset();
                setNote(e.target.value);
              }}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">{t("Only you can read this.")}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={!ready || saving || draftNote === null}
                onClick={() => {
                  if (
                    note.trim() ||
                    !savedNote.data ||
                    confirm(tr ? "Özel notu silmek istiyor musun?" : "Delete your private note?")
                  )
                    storeNote(note);
                }}
              >
                {!note.trim() && savedNote.data ? t("Delete") : t("Save note")}
              </Button>
            </div>
          </ResumeDetails>
        </div>
      </div>
      {id && prefs.lists.some((l) => l.films.some((item) => item.ref === id)) && (
        <p className="mt-5 text-sm text-muted-foreground">
          {tr ? "Listelerim" : "My lists"} ·{" "}
          {prefs.lists
            .filter((l) => l.films.some((item) => item.ref === id))
            .map((l) => l.name)
            .join(" · ")}
        </p>
      )}
      <Audience id={id} info={info} />
      {info && <Credits info={info} />}
      {related.isError && (
        <ErrorNote
          message={
            series
              ? tr
                ? "Benzer diziler yüklenemedi."
                : "Could not load similar series."
              : tr
                ? "Benzer filmler yüklenemedi."
                : "Could not load similar films."
          }
          onRetry={() => void related.refetch()}
        />
      )}
      <Shelf
        title={
          series
            ? tr
              ? "Benzer diziler"
              : "Similar series"
            : tr
              ? "Benzer filmler"
              : "Similar films"
        }
        items={similar}
      />
      <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-xl font-semibold">{t("Reviews")}</h2>
        <Button
          variant={circle ? "outline" : popular ? "outline" : "default"}
          size="sm"
          onClick={() => {
            setCircle(false);
            setPopular(false);
          }}
        >
          {tr ? "En yeni" : "Latest"}
        </Button>
        <Button
          variant={circle ? "outline" : popular ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setCircle(false);
            setPopular(true);
          }}
        >
          {t("Popular")}
        </Button>
        <Button
          variant={circle ? "default" : "outline"}
          size="sm"
          disabled={!links.isSuccess}
          onClick={() => {
            setCircle(true);
            setPopular(false);
          }}
        >
          {tr ? "Takip ettiklerim" : "My circle"}
        </Button>
      </div>
      <div className="space-y-4">
        {reviews.isError && !reviews.data ? (
          <ErrorNote
            message={t("Could not load reviews.")}
            onRetry={() => void reviews.refetch()}
          />
        ) : on && reviews.isPending ? (
          <CineLoading compact />
        ) : reviews.data?.pages[0]?.items.length ? (
          reviews.data.pages
            .flatMap((page) => page.items)
            .map((r) => <ReviewCard review={r} key={r.id} />)
        ) : (
          <EmptyState title={t("No reviews yet")} />
        )}
        {reviews.hasNextPage && (
          <More
            busy={reviews.isFetching}
            load={() => void reviews.fetchNextPage()}
            failed={reviews.isFetchNextPageError}
          />
        )}
      </div>
      <ReviewComposer
        open={writing}
        onOpenChange={setWriting}
        filmRef={filmRef}
        filmTitle={title}
        getFilmId={getFilmId}
        initial={mine ?? null}
        defaultRating={log.data?.rating == null ? null : Number(log.data.rating)}
        onPosted={() => void refresh()}
      />
    </Page>
  );
}
