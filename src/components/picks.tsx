import { replaceDates } from "@/lib/viewing-dates";
import { StarInput } from "./stars";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { watchedIndex } from "@/lib/watched-index";
import { Eye, EyeOff, Check, Plus, LoaderCircle } from "lucide-react";
import { recommendationWhy } from "@/lib/recommend";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { ensureFilm } from "@/lib/films.functions";
import { getUserFilm, saveUserFilm, watchedHistory } from "@/lib/api";
import type { FilmLite } from "@/lib/types";
import { Button } from "./ui/button";
export function HideWatched() {
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const Icon = prefs.hideWatched ? EyeOff : Eye;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={prefs.hideWatched}
      onClick={() => update({ hideWatched: !prefs.hideWatched })}
      className="group inline-flex min-h-10 cursor-pointer items-center gap-2 self-center rounded-full border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary aria-checked:border-primary/40 aria-checked:bg-primary/10"
    >
      <Icon aria-hidden className="size-4 text-muted-foreground group-aria-checked:text-primary" />
      {tr ? "İzlediklerimi gizle" : "Hide watched films"}
      <span
        aria-hidden
        className="ml-1 flex h-5 w-9 shrink-0 items-center rounded-full bg-muted-foreground/35 p-0.5 transition-colors group-aria-checked:bg-primary"
      >
        <span className="size-4 rounded-full bg-white shadow-sm transition-transform group-aria-checked:translate-x-4 motion-reduce:transition-none" />
      </span>
    </button>
  );
}
const quickStyle =
  "grid size-8 shrink-0 place-items-center rounded-full border bg-background/95 text-foreground shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70";
export function QuickAdd({ film }: { film: FilmLite }) {
  const { userId } = useMe(),
    tr = useLang().lang === "tr";
  const library = useLibrary();
  const [rate, setRate] = useState(false);
  const [stars, setStars] = useState<number | null>(null);
  type Action = "list" | "watched" | "unwatch";
  const [busy, setBusy] = useState<Action | null>(null);
  const ensure = useServerFn(ensureFilm);
  const qc = useQueryClient();
  // All posters share the same history request as the vault and the feed.
  const { data: watched, isPending: checkingVault } = useQuery({
    queryKey: ["vault", "history", userId, userId],
    queryFn: () => watchedHistory(userId!),
    enabled: !!userId,
    select: (rows) => {
      const index = watchedIndex(rows);
      return index.has(film.ref) || (!!film.tmdbRef && index.has(film.tmdbRef));
    },
  });
  const { data: listed, isPending: checkingList } = useQuery({
    queryKey: ["watchlist", "history", userId, userId],
    queryFn: () => watchedHistory(userId!, true),
    enabled: !!userId,
    select: (rows) => {
      const index = watchedIndex(rows);
      return index.has(film.ref) || (!!film.tmdbRef && index.has(film.tmdbRef));
    },
  });
  const label = listed
    ? tr
      ? "İzleme listende"
      : "On your watchlist"
    : tr
      ? "İzleme listesine ekle"
      : "Add to watchlist";
  const seenLabel = watched
    ? tr
      ? "İzledim işaretini kaldır"
      : "Mark as unwatched"
    : tr
      ? "İzledim"
      : "Mark as watched";
  async function updateFilm(action: Action, rating: number | null = null) {
    if (!userId || busy) return;
    setBusy(action);
    const archive = action !== "list";
    const removing = action === "unwatch";
    try {
      const id = (await ensure({ data: { ref: film.ref } })).id;
      const previous = await getUserFilm(userId, id);
      const refresh = () =>
        Promise.all(
          (archive
            ? ["film", "artist", "audience", "user-film", "vault", "watchlist", "stats", "recs"]
            : ["watchlist", "user-film"]
          ).map((k) => qc.invalidateQueries({ queryKey: [k] })),
        );
      if (removing && !previous?.watched) {
        await refresh();
        return;
      }
      if (!removing && (archive ? previous?.watched : previous?.on_watchlist)) {
        toast(
          archive
            ? tr
              ? "Zaten arşivinde"
              : "Already in your vault"
            : tr
              ? "Zaten izleme listende"
              : "Already on your watchlist",
        );
        setRate(false);
        void refresh();
        return;
      }
      const today = new Date().toLocaleDateString("sv");
      await saveUserFilm(
        userId,
        id,
        removing
          ? { watched: false, watched_on: null, rating: null }
          : archive
            ? {
                watched: true,
                watched_on: today,
                on_watchlist: false,
                ...(rating !== null ? { rating } : {}),
              }
            : { on_watchlist: true },
      );
      const oldDates = removing ? library?.prefs.rewatches[id] : undefined;
      if (oldDates?.length) library.update(replaceDates(id));
      setRate(false);
      const refreshing = refresh();
      async function undo() {
        if (!userId) return;
        if (archive) {
          const latest = await getUserFilm(userId, id);
          if (
            removing
              ? !latest || latest.watched || latest.watched_on != null || latest.rating != null
              : !latest?.watched ||
                latest.watched_on !== today ||
                latest.on_watchlist ||
                (latest.rating ?? null) !== (rating ?? previous?.rating ?? null)
          ) {
            toast(
              tr
                ? "Film kaydı değiştiği için geri alınamadı."
                : "This film has changed since you saved it.",
            );
            return;
          }
        }
        await saveUserFilm(
          userId,
          id,
          removing
            ? {
                watched: true,
                watched_on: previous?.watched_on ?? null,
                rating: previous?.rating ?? null,
              }
            : archive
              ? {
                  watched: false,
                  ...(rating !== null ? { rating: previous?.rating ?? null } : {}),
                  watched_on: previous?.watched_on ?? null,
                  on_watchlist: previous?.on_watchlist ?? false,
                }
              : { on_watchlist: false },
        );
        if (oldDates?.length) library.update(replaceDates(id, oldDates));
        await refresh();
      }
      toast.success(
        removing
          ? tr
            ? "Arşivden kaldırıldı"
            : "Removed from vault"
          : archive
            ? tr
              ? "Arşivine eklendi"
              : "Added to your vault"
            : tr
              ? "İzleme listene eklendi"
              : "Added to watchlist",
        {
          id: `poster-${archive ? "watch" : "list"}-${userId}-${id}`,
          duration: 8000,
          description: film.title,
          action: {
            label: tr ? "Geri al" : "Undo",
            onClick: () =>
              void undo().catch(() => toast.error(tr ? "Kaydedilemedi" : "Could not save")),
          },
        },
      );
      await refreshing;
    } catch {
      toast.error(tr ? "Değişiklik kaydedilemedi" : "Could not save changes");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div
      className="poster-actions absolute right-1 top-1 z-10 flex flex-col gap-1.5 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 [@media(hover:none)]:opacity-100"
      data-card-control=""
    >
      <button
        type="button"
        disabled={!!busy || !userId}
        aria-pressed={!!listed}
        aria-busy={checkingList || busy === "list"}
        className={
          quickStyle +
          " aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        }
        aria-label={label + " · " + film.title}
        title={label}
        onClick={() =>
          listed
            ? toast(tr ? "Zaten izleme listende" : "Already on your watchlist")
            : void updateFilm("list")
        }
      >
        {busy === "list" || checkingList ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : listed ? (
          <Check size={17} />
        ) : (
          <Plus size={17} />
        )}
      </button>
      <button
        type="button"
        disabled={!!busy || !userId}
        aria-pressed={!!watched}
        className={
          quickStyle +
          " aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        }
        aria-label={seenLabel + " · " + film.title}
        title={seenLabel}
        onClick={() => (watched ? void updateFilm("unwatch") : (setStars(null), setRate(true)))}
      >
        {checkingVault || busy === "watched" || busy === "unwatch" ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : watched ? (
          <Check size={17} />
        ) : (
          <Eye size={17} />
        )}
      </button>
      {rate && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!busy) setRate(open);
          }}
        >
          <DialogContent
            overlayClassName="z-[180]"
            className="z-[181] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <DialogTitle className="px-3 font-display text-2xl [overflow-wrap:anywhere]">
              {film.title}
            </DialogTitle>
            <DialogDescription>
              {tr ? "Kaç yıldız verirsin?" : "How would you rate it?"}
            </DialogDescription>
            <div className="flex flex-col items-center gap-2">
              <StarInput
                label={tr ? "Puanın" : "Your rating"}
                value={stars}
                onChange={setStars}
                disabled={!!busy}
                half
                className="text-4xl"
              />
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {stars
                  ? stars.toLocaleString(tr ? "tr" : "en") + " / 5"
                  : tr
                    ? "Puan isteğe bağlı"
                    : "Rating optional"}
              </span>
            </div>
            <Button disabled={!!busy} onClick={() => void updateFilm("watched", stars)}>
              {busy
                ? tr
                  ? "Kaydediliyor…"
                  : "Saving…"
                : stars
                  ? tr
                    ? "Puanla ve arşive ekle"
                    : "Rate and archive"
                  : tr
                    ? "Puansız arşive ekle"
                    : "Archive without rating"}
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
export function PickOptions({ film }: { film: FilmLite & { reason?: string | null } }) {
  const { prefs, update } = useLibrary();
  const { lang, t } = useLang(),
    tr = lang === "tr";
  const why = recommendationWhy(film, tr, t);
  return (
    <details className="mt-1 text-xs text-muted-foreground">
      <summary className="cursor-pointer">{tr ? "Neden?" : "Why?"}</summary>
      <p className="my-2 break-words">{why}</p>
      <button
        type="button"
        className="min-h-8 max-w-full cursor-pointer rounded-md text-left text-[11px] font-medium underline underline-offset-4 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
        onClick={() => {
          if (update({ dismissed: [...new Set([...prefs.dismissed, film.ref])] }))
            toast(tr ? "Öneri gizlendi" : "Suggestion hidden", {
              action: {
                label: tr ? "Geri al" : "Undo",
                onClick: () => {
                  update((current) => ({
                    dismissed: current.dismissed.filter((id) => id !== film.ref),
                  }));
                },
              },
            });
        }}
      >
        {tr ? "İlgilenmiyorum" : "Not interested"}
      </button>
    </details>
  );
}
export function RefreshPicks({ reload }: { reload: () => void }) {
  const { prefs, update } = useLibrary(),
    tr = useLang().lang === "tr";
  return (
    <div className="my-2 flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={reload}>
        {tr ? "Önerileri yenile" : "Refresh picks"}
      </Button>
      {!!prefs.dismissed.length && (
        <Button size="sm" variant="ghost" onClick={() => update({ dismissed: [] })}>
          {tr ? "Gizlenenleri göster" : "Restore hidden"}
        </Button>
      )}
    </div>
  );
}
