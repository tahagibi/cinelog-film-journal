import { datesFor } from "@/lib/viewing-dates";
import type { VaultEntry } from "./api";
export type ImportRow = {
  title: string;
  tmdbRef?: string;
  series?: boolean;
  occurrence?: number;
  year: number | null;
  rating: number | null;
  date: string | null;
};
function cells(input: string) {
  const records: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  const separator = input.split(/\r?\n/, 1)[0]?.includes(";") ? ";" : ",";
  for (let i = 0; i < input.length; i++) {
    const c = input[i]!;
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === separator || c === "\n" || c === "\r")) {
      row.push(cell.trim());
      cell = "";
      if (c !== separator) {
        if (row.some(Boolean)) records.push(row);
        row = [];
        if (c === "\r" && input[i + 1] === "\n") i++;
      }
    } else cell += c;
  }
  if (quoted) throw Error("Unclosed field");
  row.push(cell.trim());
  if (row.some(Boolean)) records.push(row);
  return records;
}
export function parseFilmCsv(input: string) {
  const rows = cells(input.replace(/^\uFEFF/, ""));
  const header =
    rows
      .shift()
      ?.map((h) => h.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i")) ??
    [];
  function column(...names: string[]) {
    return names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1;
  }
  const name = column("name", "title", "film", "baslik"),
    year = column("year", "yil"),
    rating = column("your rating", "rating", "puan"),
    date = column("watched date", "watched on", "date rated", "izleme tarihi");
  if (name < 0) throw Error("Missing title");
  const ref = column("tmdb ref"),
    type = column("media type", "title type", "tur"),
    escaped = column("escaped title"),
    occurrence = column("viewing");
  const unique = new Map<string, ImportRow>();
  let skipped = 0;
  for (const row of rows) {
    const raw = row[name]?.trim();
    const title = row[escaped] === "1" ? raw?.replace(/^'(?=\s*[=+@-])/, "") : raw,
      tmdbRef = row[ref] || "",
      series =
        tmdbRef.startsWith("tmdb-tv-") ||
        /^(tv|tv series|tv mini series|tvseries|tvminiseries|series|dizi)$/i.test(row[type] ?? ""),
      ordinal = Number(row[occurrence] || 1),
      y = row[year] ? Number(row[year]) : null,
      score = row[rating]
        ? Number(row[rating]!.replace(",", ".")) / (header[rating] === "your rating" ? 2 : 1)
        : null,
      d = row[date] || null;
    if (
      !title ||
      title.length > 2000 ||
      (tmdbRef && !/^tmdb-(?:tv-)?[1-9]\d{0,9}$/.test(tmdbRef)) ||
      !Number.isSafeInteger(ordinal) ||
      ordinal < 1 ||
      ordinal > 10000 ||
      (y !== null && (!Number.isInteger(y) || y < 1800 || y > 2200)) ||
      (score !== null && (!Number.isInteger(score * 2) || score < 0.5 || score > 5)) ||
      (d &&
        (!/^\d{4}-\d\d-\d\d$/.test(d) ||
          !Number.isFinite(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d ||
          d > new Date().toLocaleDateString("sv")))
    ) {
      skipped++;
      continue;
    }
    const key = JSON.stringify([tmdbRef || [title.toLowerCase(), y, series], d, ordinal]);
    if (unique.has(key)) {
      skipped++;
      continue;
    }
    unique.set(key, {
      title,
      year: y,
      rating: score,
      date: d,
      ...(tmdbRef ? { tmdbRef } : {}),
      ...(series ? { series } : {}),
      ...(ordinal > 1 ? { occurrence: ordinal } : {}),
    });
  }
  return { items: [...unique.values()], skipped };
}
export function filmCsv(
  rows: VaultEntry[],
  watchlist: boolean,
  extra: Record<string, string[]> = {},
) {
  const field = (s: string) => '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
  return (
    "\uFEFFName,Year,Rating,Watched Date,Media Type,TMDB Ref,Escaped Title,Viewing\r\n" +
    rows
      .flatMap((r) => {
        const seen = new Map<string, number>();
        const ref = r.film.tmdbRef ?? "";
        return (
          watchlist ? [""] : [r.watchedOn ?? "", ...datesFor(r.watchedOn, extra[r.film.ref])]
        ).map((day) => {
          const count = (seen.get(day) ?? 0) + 1;
          seen.set(day, count);
          return [
            field(r.film.title),
            r.film.year ?? "",
            watchlist ? "" : (r.rating ?? ""),
            day,
            ref.startsWith("tmdb-tv-") ? "tv" : "movie",
            /^tmdb-(?:tv-)?\d+$/.test(ref) ? ref : "",
            /^\s*[=+@-]/.test(r.film.title) ? 1 : 0,
            count,
          ].join(",");
        });
      })
      .join("\r\n")
  );
}
// Reimporting the same diary must not append the same viewing again.
export function mergeViewings(first: string, extra: string[], day: string, occurrence = 1) {
  const days = [first, ...datesFor(first, extra)].sort();
  if (days.filter((d) => d === day).length >= occurrence) return null;
  days.push(day);
  days.sort();
  return { first: days[0]!, extra: days.slice(1) };
}
