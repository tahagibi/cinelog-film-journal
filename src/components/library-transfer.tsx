import { displayDate } from "@/lib/display-date";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useLang } from "@/lib/i18n";
import { getUserFilm, saveUserFilm, type VaultEntry } from "@/lib/api";
import { searchFilms, ensureFilm } from "@/lib/films.functions";
import { filmCsv, parseFilmCsv, type ImportRow } from "@/lib/film-csv";
import { Button } from "./ui/button";
import { toast } from "sonner";
export function LibraryTransfer({
  user,
  watchlist,
  rows,
  refresh,
}: {
  user: string;
  watchlist: boolean;
  rows: VaultEntry[];
  refresh: () => Promise<unknown>;
}) {
  const tr = useLang().lang === "tr";
  const search = useServerFn(searchFilms),
    ensure = useServerFn(ensureFilm);
  const [items, setItems] = useState<ImportRow[]>([]),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [offset, setOffset] = useState(0);
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  async function run() {
    if (
      !confirm(
        tr
          ? "Önizlemedeki filmler eklensin mi? Mevcut kayıtlar korunur."
          : "Add the previewed films? Existing entries will be preserved.",
      )
    )
      return;
    setBusy(true);
    stop.current = false;
    let added = 0,
      existing = 0;
    const failed: string[] = [];
    for (let i = offset; i < Math.min(items.length, offset + 30) && !stop.current; i++) {
      const entry = items[i]!;
      setStatus(i + 1 + " / " + items.length + " · " + entry.title);
      try {
        const result = await search({
          data: { q: entry.title, category: "Trending", page: 1, language: "en-US" },
        });
        const matches = result.results.filter(
          (f) =>
            f.title.toLowerCase() === entry.title.toLowerCase() &&
            (!entry.year || entry.year === f.year),
        );
        if (matches.length !== 1) throw Error();
        if (stop.current) break;
        const { id } = await ensure({ data: { ref: matches[0]!.ref } });
        const prior = await getUserFilm(user, id);
        if (stop.current) break;
        if (watchlist ? prior?.on_watchlist : prior?.watched) existing++;
        else {
          await saveUserFilm(
            user,
            id,
            watchlist
              ? { on_watchlist: true }
              : {
                  watched: true,
                  watched_on: entry.date ?? new Date().toLocaleDateString("sv"),
                  rating: entry.rating ?? prior?.rating ?? null,
                },
          );
          added++;
        }
      } catch {
        failed.push(entry.title);
      }
      setOffset(i + 1);
    }
    setStatus(
      (tr ? "Eklenen " : "Added ") +
        added +
        " · " +
        (tr ? "Zaten kayıtlı " : "Existing ") +
        existing +
        " · " +
        (tr ? "Eşleşmeyen veya kaydedilemeyen " : "Unmatched or failed ") +
        failed.length +
        " " +
        failed.join(", "),
    );
    setBusy(false);
    await refresh();
  }
  return (
    <details className="mb-4 rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer">
        {tr ? "CSV içe ve dışa aktar" : "Import and export CSV"}
      </summary>
      <div className="mt-3 space-y-3">
        <Button
          variant="outline"
          disabled={!rows.length}
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([filmCsv(rows, watchlist)], { type: "text/csv;charset=utf-8" }),
            );
            a.download = watchlist ? "cinelog-watchlist.csv" : "cinelog-vault.csv";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          {tr ? "Filtrelenmiş sonuçları indir" : "Export filtered results"} ({rows.length})
        </Button>
        <p className="text-muted-foreground">
          {tr
            ? "Letterboxd, IMDb veya CineLog CSV dosyası seç. Yalnızca tek bir filmle tam eşleşen kayıtlar eklenir. Tekrarlar ve mevcut kayıtlar atlanır."
            : "Choose a Letterboxd, IMDb or CineLog CSV. Only unique exact matches are imported. Duplicates and existing entries are skipped."}{" "}
          {!watchlist &&
            (tr
              ? "IMDb puanları ikiye bölünür. İzleme tarihi yoksa puan tarihi, o da yoksa bugün kullanılır."
              : "IMDb ratings are halved. Missing viewing dates use the rating date or today.")}
        </p>
        <input
          className="max-w-full"
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          aria-label="CSV"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setItems([]);
            setOffset(0);
            setStatus("");
            try {
              if (f.size > 5000000) throw Error();
              const data = parseFilmCsv(await f.text());
              setItems(data.items);
              setStatus(
                data.items.length +
                  (tr ? " film · atlanan satır " : " films · skipped rows ") +
                  data.skipped,
              );
            } catch {
              toast.error(
                tr ? "En fazla 5 MB geçerli bir CSV seç." : "Choose a valid CSV up to 5 MB.",
              );
            }
          }}
        />
        <p role="status" className="break-words">
          {status}
        </p>
        {offset < items.length && (
          <>
            <ol className="max-h-44 overflow-auto">
              {items.slice(offset, offset + 30).map((r) => (
                <li key={r.title + "|" + r.year}>
                  {r.title} {r.year} {!watchlist && r.rating && "★ " + r.rating}{" "}
                  {!watchlist && r.date && displayDate(r.date, tr, "full")}
                </li>
              ))}
            </ol>
            {busy ? (
              <Button
                variant="outline"
                onClick={() => {
                  stop.current = true;
                }}
              >
                {tr ? "Durdur" : "Stop"}
              </Button>
            ) : (
              <Button onClick={() => void run()}>
                {tr ? "İçe aktar" : "Import"} ({Math.min(30, items.length - offset)})
              </Button>
            )}
          </>
        )}
      </div>
    </details>
  );
}
