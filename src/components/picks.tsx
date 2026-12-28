import { Eye, EyeOff } from "lucide-react";
import { recommendationWhy } from "@/lib/recommend";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { ensureFilm } from "@/lib/films.functions";
import { getUserFilm, saveUserFilm } from "@/lib/api";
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
export function QuickAdd({ film }: { film: FilmLite }) {
  const { userId } = useMe(),
    tr = useLang().lang === "tr";
  const [busy, setBusy] = useState(false);
  const ensure = useServerFn(ensureFilm);
  const qc = useQueryClient();
  const label = tr ? "İzleme listesine ekle" : "Add to watchlist";
  async function add() {
    if (!userId || busy) return;
    setBusy(true);
    try {
      const id = (await ensure({ data: { ref: film.ref } })).id;
      if ((await getUserFilm(userId, id))?.on_watchlist) {
        toast(tr ? "Zaten izleme listende" : "Already on your watchlist");
        return;
      }
      const save = async (on_watchlist: boolean) => {
        await saveUserFilm(userId, id, { on_watchlist });
        await Promise.all(
          ["watchlist", "user-film"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
        );
      };
      await save(true);
      toast.success(tr ? "İzleme listene eklendi" : "Added to watchlist", {
        description: film.title,
        action: {
          label: tr ? "Geri al" : "Undo",
          onClick: () =>
            void save(false).catch(() => toast.error(tr ? "Kaydedilemedi" : "Could not save")),
        },
      });
    } catch {
      toast.error(tr ? "Film eklenemedi" : "Could not add film");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      disabled={busy || !userId}
      className="absolute right-1 top-1 z-10 grid size-8 place-items-center rounded-full border bg-background/95 text-xl hover:bg-primary hover:text-primary-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      aria-label={label + " · " + film.title}
      title={label}
      onClick={() => void add()}
    >
      {busy ? "…" : "+"}
    </button>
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
