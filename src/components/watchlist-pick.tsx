import { Shuffle } from "lucide-react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useLang } from "@/lib/i18n";
import { randomPick } from "@/lib/discovery";
import type { VaultEntry } from "@/lib/api";
import { Button } from "./ui/button";
import { Poster } from "./poster";
import { FilmName } from "./film-name";

export function WatchlistPick({ rows }: { rows: VaultEntry[] }) {
  const tr = useLang().lang === "tr";
  const [draw, setDraw] = useState({ ref: "", history: [] as string[] });
  const selected = rows.find((r) => r.film.ref === draw.ref)?.film;
  const choose = () => {
    const candidates = rows.map(({ film, rating }) => ({ ...film, score: rating }));
    const next = randomPick(candidates, draw.history, draw.ref, false);
    if (next) setDraw(next);
  };
  return (
    <section className="mb-4 rounded-2xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">
          {tr ? "Bu akşam ne izlesem?" : "What should I watch tonight?"}
        </h2>
        <Button variant="outline" size="sm" onClick={choose} disabled={!rows.length}>
          <Shuffle className="size-4" />
          {selected
            ? tr
              ? "Başka bir film"
              : "Another pick"
            : tr
              ? "Rastgele seç"
              : "Pick randomly"}
        </Button>
      </div>
      {selected && (
        <Link
          to="/film/$ref"
          params={{ ref: selected.ref }}
          className="mt-3 flex items-center gap-3 rounded-xl border bg-background p-2 hover:border-primary"
        >
          <Poster
            filmRef={selected.ref}
            title={selected.title}
            src={selected.posterUrl}
            className="w-16 shrink-0"
          />
          <span className="min-w-0">
            <span className="block text-xs font-medium text-primary">
              {tr ? "İzleme listenden" : "From your watchlist"}
            </span>
            <span className="block font-semibold break-words">
              <FilmName filmRef={selected.ref} title={selected.title} />
            </span>
            <span className="text-xs text-muted-foreground">{selected.year ?? ""}</span>
          </span>
        </Link>
      )}
      {!rows.length && (
        <p className="mt-2 text-sm text-muted-foreground">
          {tr ? "Mevcut filtrelere uyan film yok." : "No films match your filters."}
        </p>
      )}
    </section>
  );
}
