import type { VaultEntry } from "./api";
export type ImportRow = {
  title: string;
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
  const header = rows.shift()?.map((h) => h.toLowerCase()) ?? [];
  function column(...names: string[]) {
    return names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1;
  }
  const name = column("name", "title", "film", "başlık"),
    year = column("year", "yıl"),
    rating = column("your rating", "rating", "puan"),
    date = column("watched date", "watched on", "date rated", "izleme tarihi");
  if (name < 0) throw Error("Missing title");
  const unique = new Map<string, ImportRow>();
  let skipped = 0;
  for (const row of rows) {
    const title = row[name]?.trim(),
      y = row[year] ? Number(row[year]) : null,
      score = row[rating]
        ? Number(row[rating]!.replace(",", ".")) / (header[rating] === "your rating" ? 2 : 1)
        : null,
      d = row[date] || null;
    if (
      !title ||
      title.length > 100 ||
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
    const key = title.toLowerCase() + "|" + y;
    if (unique.has(key)) {
      skipped++;
      continue;
    }
    unique.set(key, { title, year: y, rating: score, date: d });
  }
  return { items: [...unique.values()], skipped };
}
export function filmCsv(rows: VaultEntry[], watchlist: boolean) {
  const field = (s: string) => '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
  return (
    "\uFEFFName,Year,Rating,Watched Date\r\n" +
    rows
      .map((r) =>
        [
          field(r.film.title),
          r.film.year ?? "",
          watchlist ? "" : (r.rating ?? ""),
          watchlist ? "" : (r.watchedOn ?? ""),
        ].join(","),
      )
      .join("\r\n")
  );
}
