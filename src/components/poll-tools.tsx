import { useState, useRef } from "react";
import { ChevronLeft, ChevronRight, Trash2, Pencil, X } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "./ui/dialog";
import { ChoiceMenu } from "./choice-menu";
import { FilmPicker } from "./posts";
import { Poster } from "./poster";
import { useChat } from "@/hooks/use-chat";
import type { Poll } from "@/lib/social";
import type { FilmLite } from "@/lib/types";

export function PollPosters({ films, tr }: { films: FilmLite[]; tr: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, set] = useState(0);
  if (!films.length) return null;
  const current = Math.min(index, films.length - 1);
  function move(n: number) {
    const el = track.current;
    if (el)
      el.scrollTo({
        left: n * el.clientWidth,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return (
    <div className="mt-3 flex min-w-0 items-center justify-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 rounded-full border"
        disabled={current === 0}
        aria-label={tr ? "Önceki film" : "Previous film"}
        onClick={() => move(current - 1)}
      >
        <ChevronLeft />
      </Button>
      <div className="min-w-0 w-36">
        <div
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientWidth) set(Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
          }}
          className="flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        >
          {films.map((f) => (
            <div
              key={f.ref}
              className="w-full min-w-0 shrink-0 snap-center snap-always text-center"
            >
              <Poster
                title={f.title}
                src={f.posterUrl}
                filmRef={f.ref}
                className="mx-auto w-28 max-w-full"
                glow={false}
              />
              <p className="mt-2 truncate font-medium" title={f.title}>
                {f.title}
              </p>
            </div>
          ))}
        </div>
        <p aria-live="polite" className="text-center text-xs tabular-nums text-muted-foreground">
          {current + 1} / {films.length}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 rounded-full border"
        disabled={current === films.length - 1}
        aria-label={tr ? "Sonraki film" : "Next film"}
        onClick={() => move(current + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

export function DeletePoll({ room, id, done }: { room: string; id: string; done?: () => void }) {
  const { send, busy, tr } = useChat();
  const [open, set] = useState(false);
  return (
    <Dialog open={open} onOpenChange={set}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive">
          <Trash2 />
          {tr ? "Oylamayı sil" : "Delete poll"}
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] rounded-2xl bg-card">
        <DialogTitle>{tr ? "Oylama silinsin mi?" : "Delete this poll?"}</DialogTitle>
        <DialogDescription>
          {tr
            ? "Oylama, oylar ve sohbet kartı herkes için silinecek. Bu işlem geri alınamaz."
            : "The poll, votes and chat card will be removed for everyone. This cannot be undone."}
        </DialogDescription>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => set(false)}>
            {tr ? "Vazgeç" : "Cancel"}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() =>
              send("deletePoll", { room, poll: id }, () => {
                set(false);
                done?.();
              })
            }
          >
            {tr ? "Sil" : "Delete"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function EditPoll({ room, p }: { room: string; p: Poll }) {
  const { send, busy, tr } = useChat();
  const [open, set] = useState(false);
  const [films, update] = useState<FilmLite[]>([]);
  const [duration, time] = useState(0);
  const [mode, change] = useState(p.mode);
  const draft = p.phase === "draft";
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          update(p.options);
          time(0);
          change(p.mode);
        }
        set(v);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil />
          {tr ? "Düzenle" : "Edit"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] grid-cols-1 overflow-y-auto rounded-2xl bg-card">
        <DialogTitle>{tr ? "Oylamayı düzenle" : "Edit poll"}</DialogTitle>
        <DialogDescription>
          {draft
            ? tr
              ? "Öneri modunu seç. Filmleri oylama ekranından ekleyip çıkarabilirsin."
              : "Choose the suggestion mode. Manage films on the poll screen."
            : tr
              ? "Kaldırdığın filmlere verilen oylar silinir. Diğer oylar korunur."
              : "Votes for removed films will be lost. Other votes are kept."}
        </DialogDescription>
        {draft ? (
          <ChoiceMenu
            aria-label={tr ? "Öneri modu" : "Suggestion mode"}
            value={mode}
            onValueChange={(v) => change(v as Poll["mode"])}
          >
            <option value="approval">{tr ? "Onaylı" : "Approval"}</option>
            <option value="open">{tr ? "Açık" : "Open"}</option>
            <option value="closed">{tr ? "Kapalı" : "Closed"}</option>
          </ChoiceMenu>
        ) : (
          <>
            <div>
              {films.map((f) => (
                <div className="flex items-center gap-2 border-b py-1" key={f.ref}>
                  <Poster
                    title={f.title}
                    src={f.posterUrl}
                    filmRef={f.ref}
                    className="w-8 shrink-0"
                  />
                  <span className="flex-1 truncate text-sm">{f.title}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={(tr ? "Kaldır " : "Remove ") + f.title}
                    onClick={() => update(films.filter((x) => x.ref !== f.ref))}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {films.length < 10 && (
                <FilmPicker
                  pick={(f) => {
                    if (!films.some((x) => x.ref === f.ref)) update([...films, f]);
                  }}
                />
              )}
              <span className="text-xs text-muted-foreground">
                {films.length}/10 · {tr ? "En az 2 film" : "Minimum 2 films"}
              </span>
            </div>
            <ChoiceMenu
              aria-label={tr ? "Kalan süre" : "Remaining time"}
              value={duration}
              onValueChange={(v) => time(+v)}
            >
              <option value="0">{tr ? "Bitiş saatini koru" : "Keep end time"}</option>
              {[5, 15, 30, 60, 180, 1440].map((n) => (
                <option key={n} value={n}>
                  {tr ? "Şu andan itibaren" : "From now"} · {n} {tr ? "dk" : "min"}
                </option>
              ))}
            </ChoiceMenu>
          </>
        )}
        <Button
          disabled={busy || (!draft && films.length < 2)}
          onClick={() =>
            draft
              ? send("pollMode", { room, poll: p.id, mode }, () => set(false))
              : send(
                  "editPoll",
                  {
                    room,
                    poll: p.id,
                    refs: films.map((f) => f.ref),
                    ...(duration ? { duration } : {}),
                  },
                  () => set(false),
                )
          }
        >
          {tr ? "Kaydet" : "Save"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
