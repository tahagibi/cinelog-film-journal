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
import { ensureFilm, getFilm, getExtras } from "@/lib/films.functions";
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
  const [popular, setPopular] = useState(false);
  const extra = useQuery({
    queryKey: ["extras", filmRef, lang],
    queryFn: () => extraFn({ data: { ref: filmRef, language: tr ? "tr-TR" : "en-US" } }),
    staleTime: 300000,
  });
  const info = extra.data?.details ?? null;
  const qc = useQueryClient();
  const getFn = useServerFn(getFilm);
  const ensureFn = useServerFn(ensureFilm);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");

  const film = useQuery({
    queryKey: ["film", filmRef],
    queryFn: () => getFn({ data: { ref: filmRef } }),
  });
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
    queryKey: ["reviews", "film", id, userId, popular],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => reviewPage({ film: id!, popular }, pageParam),
    getNextPageParam: (last, pages) => (last.more ? pages.length : undefined),
    enabled: on,
  });
  const own = useQuery({
    queryKey: ["reviews", "mine", id, userId],
    queryFn: () => reviewPage({ film: id!, author: userId! }, 0),
    enabled: on,
  });
  useEffect(() => {
    if (savedNote.data !== undefined) setNote(savedNote.data);
  }, [savedNote.data]);

  const getFilmId = async () => id ?? (await ensureFn({ data: { ref: filmRef } })).id;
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
    mutationFn: async () => saveNote(userId!, await getFilmId(), note),
    onSuccess: async () => {
      await refresh();
      toast.success(t("Note saved"));
    },
    onError: (e) => toast.error(t(e.message)),
  });

  if (film.isError)
    return (
      <Page title="Film">
        <ErrorNote
          message={t("This film could not be loaded.")}
          onRetry={() => void film.refetch()}
        />
      </Page>
    );
  if (film.isPending) return <Page title={t("Loading")}>{null}</Page>;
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
  const mine = own.data?.items[0];
  const title = info?.title || f.title;
  const similar = info?.similar.length ? info.similar : (extra.data?.related ?? []);

  return (
    <Page title={title}>
      {info?.backdrop && (
        <div className="relative mb-6 aspect-[3/1] overflow-hidden rounded-xl">
          <img alt="" className="size-full object-cover" src={info.backdrop} />
          <div className="absolute inset-0 bg-linear-to-t from-background via-transparent to-transparent" />
        </div>
      )}
      {extra.isError && (
        <ErrorNote
          message={tr ? "Ek film bilgileri yüklenemedi." : "Extra film details unavailable."}
          onRetry={() => void extra.refetch()}
        />
      )}
      <div className="grid gap-8 sm:grid-cols-[220px_minmax(0,1fr)]">
        <Poster src={f.posterUrl} title={f.title} priority className="w-44 self-start sm:w-full" />
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {[f.year, f.runtime ? `${f.runtime} min` : null, ...f.genres.map(t)]
              .filter(Boolean)
              .join(", ")}
          </p>
          <p className="max-w-prose text-soft">{info?.overview || f.overview}</p>
          {!info?.people.length && f.directors.length > 0 ? (
            <p className="text-sm">
              {t("Directed by")}: {f.directors.join(", ")}
            </p>
          ) : null}
          {!info?.people.length && f.cast.length > 0 ? (
            <p className="text-sm">
              {t("Cast")}: {f.cast.join(", ")}
            </p>
          ) : null}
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
              variant={watched ? "default" : "outline"}
              aria-pressed={watched}
              onClick={() =>
                save.mutate(
                  watched
                    ? { watched: false, watched_on: null, rating: null }
                    : { watched: true, watched_on: today, on_watchlist: false },
                )
              }
            >
              {t(watched ? "Watched" : "Mark as watched")}
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              aria-pressed={listed}
              onClick={() => save.mutate({ on_watchlist: !listed })}
            >
              {t(listed ? "On watchlist" : "Add to watchlist")}
            </Button>
            <Button
              variant="outline"
              disabled={!userId || (!!id && !own.isSuccess)}
              onClick={() => setWriting(true)}
            >
              {t(mine ? "Edit your review" : "Write a review")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <FilmActions film={{ ...f, title }} resolve={getFilmId} />
            <SendFilm film={{ ...f, title }} />
          </div>
          {watched && (
            <label className="flex flex-wrap items-center gap-3 text-sm">
              {tr ? "İzleme tarihi" : "Date watched"}
              <input
                type="date"
                className="rounded-md border bg-card p-2 [color-scheme:dark]"
                disabled={busy}
                max={today}
                value={log.data?.watched_on ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && e.target.validity.valid && v <= today) save.mutate({ watched_on: v });
                }}
              />
            </label>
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
          <div className="space-y-2">
            <label htmlFor="note" className="text-sm font-medium">
              {t("Private note")}
            </label>
            {savedNote.isError && (
              <ErrorNote
                message={tr ? "Özel not yüklenemedi." : "Could not load private note."}
                onRetry={() => void savedNote.refetch()}
              />
            )}
            <Textarea
              disabled={!!id && !savedNote.isSuccess}
              id="note"
              rows={4}
              maxLength={10000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">{t("Only you can read this.")}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={!userId || keepNote.isPending || (!!id && !savedNote.isSuccess)}
                onClick={() => keepNote.mutate()}
              >
                {t("Save note")}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <Audience id={id} info={info} />
      {info && <Credits info={info} />}
      <Shelf title={tr ? "Benzer filmler" : "Similar films"} items={similar} />
      <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-xl font-semibold">{t("Reviews")}</h2>
        <Button
          variant={popular ? "outline" : "default"}
          size="sm"
          onClick={() => setPopular(false)}
        >
          {tr ? "En yeni" : "Latest"}
        </Button>
        <Button
          variant={popular ? "default" : "outline"}
          size="sm"
          onClick={() => setPopular(true)}
        >
          {t("Popular")}
        </Button>
      </div>
      <div className="space-y-4">
        {reviews.isError && !reviews.data ? (
          <ErrorNote
            message={t("Could not load reviews.")}
            onRetry={() => void reviews.refetch()}
          />
        ) : on && reviews.isPending ? (
          t("Loading")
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
        filmTitle={title}
        getFilmId={getFilmId}
        initial={mine ?? null}
        defaultRating={log.data?.rating == null ? null : Number(log.data.rating)}
        onPosted={() => void refresh()}
      />
    </Page>
  );
}
