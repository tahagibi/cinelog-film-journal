import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { getNote, getUserFilm, reviewsWhere, saveNote, saveUserFilm } from "@/lib/api";
import { ensureFilm, getFilm } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/film/$ref")({
  head: () => pageHead("Film", "CineLog"),
  component: () => {
    const { ref } = Route.useParams();
    return <FilmPage key={ref} filmRef={ref} />;
  },
});

function FilmPage({ filmRef }: { filmRef: string }) {
  const { userId } = useMe();
  const { t } = useLang();
  const qc = useQueryClient();
  const getFn = useServerFn(getFilm);
  const ensureFn = useServerFn(ensureFilm);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");

  const film = useQuery({ queryKey: ["film", filmRef], queryFn: () => getFn({ data: { ref: filmRef } }) });
  const id = film.data?.id ?? null;
  const on = !!userId && !!id;
  const log = useQuery({ queryKey: ["user-film", id], queryFn: () => getUserFilm(userId!, id!), enabled: on });
  const savedNote = useQuery({ queryKey: ["note", id], queryFn: () => getNote(userId!, id!), enabled: on });
  const reviews = useQuery({ queryKey: ["reviews", "film", id], queryFn: () => reviewsWhere("film_id", id!), enabled: !!id });
  useEffect(() => {
    if (savedNote.data !== undefined) setNote(savedNote.data);
  }, [savedNote.data]);

  const getFilmId = async () => id ?? (await ensureFn({ data: { ref: filmRef } })).id;
  const refresh = () =>
    Promise.all(["film", "user-film", "note", "vault", "watchlist", "stats", "recs"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const save = useMutation({
    mutationFn: async (patch: Parameters<typeof saveUserFilm>[2]) => saveUserFilm(userId!, await getFilmId(), patch),
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const keepNote = useMutation({
    mutationFn: async () => saveNote(userId!, await getFilmId(), note),
    onSuccess: async () => {
      await refresh();
      toast.success(t("Note saved"));
    },
    onError: (e) => toast.error(e.message),
  });

  if (film.isError) return <Page title="Film"><ErrorNote message={t("This film could not be loaded.")} onRetry={() => void film.refetch()} /></Page>;
  if (film.isPending) return <Page title={t("Loading")}>{null}</Page>;
  const f = film.data;
  if (!f) return <Page title="Film"><EmptyState title={t("Film not found")} /></Page>;

  const watched = log.data?.watched ?? false;
  const listed = log.data?.on_watchlist ?? false;
  const today = new Date().toLocaleDateString("sv"); // local YYYY-MM-DD
  const busy = !userId || save.isPending || (!!id && log.isPending);
  const mine = reviews.data?.find((r) => r.userId === userId);

  return (
    <Page title={f.title}>
      <div className="grid gap-8 sm:grid-cols-[220px_minmax(0,1fr)]">
        <Poster src={f.posterUrl} title={f.title} priority className="w-44 self-start sm:w-full" />
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {[f.year, f.runtime ? `${f.runtime} min` : null, ...f.genres.map(t)].filter(Boolean).join(", ")}
          </p>
          <p className="max-w-prose text-soft">{f.overview}</p>
          {f.directors.length > 0 ? <p className="text-sm">{t("Directed by")}: {f.directors.join(", ")}</p> : null}
          {f.cast.length > 0 ? <p className="text-sm">{t("Cast")}: {f.cast.join(", ")}</p> : null}
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} variant={watched ? "default" : "outline"} aria-pressed={watched}
              onClick={() => save.mutate(watched ? { watched: false, watched_on: null, rating: null } : { watched: true, watched_on: today, on_watchlist: false })}>
              {t(watched ? "Watched" : "Mark as watched")}
            </Button>
            <Button disabled={busy} variant="outline" aria-pressed={listed} onClick={() => save.mutate({ on_watchlist: !listed })}>
              {t(listed ? "On watchlist" : "Add to watchlist")}
            </Button>
            <Button variant="outline" disabled={!userId || (!!id && reviews.isPending)} onClick={() => setWriting(true)}>
              {t(mine ? "Edit your review" : "Write a review")}
            </Button>
          </div>
          <div>
            <p className="text-sm font-medium">{t("Your rating")}</p>
            <StarInput half disabled={busy} label={t("Your rating")} className="text-3xl"
              value={log.data?.rating == null ? null : Number(log.data.rating)}
              onChange={(v) => save.mutate(v === null ? { rating: null } : { rating: v, watched: true, watched_on: log.data?.watched_on ?? today, on_watchlist: false })} />
          </div>
          <div className="space-y-2">
            <label htmlFor="note" className="text-sm font-medium">{t("Private note")}</label>
            <Textarea id="note" rows={4} maxLength={10000} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">{t("Only you can read this.")}</span>
              <Button size="sm" variant="outline" disabled={!userId || keepNote.isPending || (!!id && !savedNote.isSuccess)} onClick={() => keepNote.mutate()}>
                {t("Save note")}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <h2 className="mb-4 mt-10 font-display text-xl font-semibold">{t("Reviews")}</h2>
      <div className="space-y-4">
        {reviews.data?.length ? reviews.data.map((r) => <ReviewCard key={r.id} review={r} />) : <EmptyState title={t("No reviews yet")} />}
      </div>
      <ReviewComposer open={writing} onOpenChange={setWriting} filmTitle={f.title} getFilmId={getFilmId}
        initial={mine ?? null} defaultRating={log.data?.rating == null ? null : Number(log.data.rating)}
        onPosted={() => void refresh()} />
    </Page>
  );
}
