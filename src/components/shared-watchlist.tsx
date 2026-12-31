import { useTitleMatches } from "@/hooks/use-chat-history";
import { Link } from "@tanstack/react-router";
import { Check, ListPlus, Undo2, Bookmark, CircleCheck, Trash2 } from "lucide-react";
import type { GroupFilm, Room, Message } from "@/lib/social";
import type { FilmLite } from "@/lib/types";
import { closeMatch } from "@/lib/journal";
import { displayDate } from "@/lib/display-date";
import { Poster } from "./poster";
import { FilmName } from "./film-name";
import { Button } from "./ui/button";

function attribution(username: string | null | undefined, tr: boolean) {
  return username && username !== "?" ? "@" + username : tr ? "Bir üye" : "A member";
}

export function WatchlistCard({
  message,
  film,
  tr,
  open,
}: {
  message: Message;
  film: FilmLite;
  tr: boolean;
  open: () => void;
}) {
  return (
    <article
      id={"message-" + message.id}
      className="mx-auto w-full max-w-xs rounded-2xl border bg-background/60 p-3 text-sm"
    >
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-destructive">
          <ListPlus size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{attribution(message.author.username, tr)}</p>
          <p className="text-xs text-muted-foreground">
            {tr ? "Ortak izleme listesine ekledi" : "Added to the group watchlist"}
          </p>
        </div>
        <time className="shrink-0 text-xs text-muted-foreground" dateTime={message.created}>
          {displayDate(message.created, tr, "time")}
        </time>
      </div>
      <Link
        to="/film/$ref"
        params={{ ref: film.ref }}
        className="mt-3 flex min-w-0 items-center gap-3 rounded-xl border bg-card p-2 hover:border-primary/60"
      >
        <Poster
          filmRef={film.ref}
          className="w-16 shrink-0"
          title={film.title}
          src={film.posterUrl}
        />
        <div className="min-w-0">
          <div className="font-display text-base font-semibold [overflow-wrap:anywhere]">
            <FilmName filmRef={film.ref} title={film.title} />
          </div>
          <span className="text-xs text-muted-foreground">{film.year}</span>
        </div>
      </Link>
      <button
        type="button"
        className="mt-2 w-full rounded-xl bg-primary/15 py-2 text-xs font-semibold hover:bg-primary/25"
        onClick={open}
      >
        {tr ? "Ortak listeyi aç" : "Open group watchlist"}
      </button>
    </article>
  );
}

export function SharedWatchlist({
  films,
  members,
  tr,
  filter,
  busy,
  toggle,
  canRemove,
  remove,
}: Pick<Room, "films" | "members"> & {
  tr: boolean;
  filter: string;
  busy: boolean;
  toggle: (film: GroupFilm) => void;
  canRemove?: (film: GroupFilm) => boolean;
  remove?: (film: GroupFilm) => void;
}) {
  const aliases = useTitleMatches(
    films.map((f) => f.ref),
    filter,
  );
  return (
    <>
      {[false, true].map((watched) => {
        const rows = films.filter(
          (f) =>
            f.watched === watched &&
            (!filter.trim() || closeMatch(f.title, filter) || aliases.includes(f.ref)),
        );
        const Icon = watched ? CircleCheck : Bookmark;
        return (
          <section key={String(watched)} className="space-y-2">
            <h3 className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm font-semibold">
              <Icon size={17} className="text-destructive" />
              {watched ? (tr ? "İzlediklerimiz" : "Watched") : tr ? "Sıradakiler" : "Up next"}
              <span className="ml-auto rounded-full bg-primary px-2 text-xs leading-5 text-primary-foreground">
                {rows.length}
              </span>
            </h3>
            {rows.map((f) => (
              <div
                key={f.ref}
                className="flex min-w-0 items-center gap-3 rounded-xl border bg-background/60 p-2"
              >
                <Link to="/film/$ref" params={{ ref: f.ref }} className="shrink-0">
                  <Poster filmRef={f.ref} className="w-14" title={f.title} src={f.posterUrl} />
                </Link>
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1 basis-32">
                    <Link
                      to="/film/$ref"
                      params={{ ref: f.ref }}
                      className="text-sm font-semibold [overflow-wrap:anywhere]"
                    >
                      <FilmName filmRef={f.ref} title={f.title} />
                    </Link>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {f.year ? f.year + " · " : ""}
                      {attribution(f.username ?? members.find((m) => m.id === f.by)?.username, tr)}
                    </p>
                  </div>
                  <Button
                    disabled={busy}
                    variant={watched ? "outline" : "default"}
                    size="sm"
                    className="rounded-full"
                    onClick={() => toggle(f)}
                  >
                    {watched ? (
                      <>
                        <Undo2 />
                        {tr ? "Sıraya al" : "Move back"}
                      </>
                    ) : (
                      <>
                        <Check />
                        {tr ? "İzledim" : "Watched"}
                      </>
                    )}
                  </Button>
                  {canRemove?.(f) && remove && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      disabled={busy}
                      aria-label={(tr ? "Listeden kaldır · " : "Remove from list · ") + f.title}
                      onClick={() => remove(f)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}
