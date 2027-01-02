import { datesFor, validViewingDay } from "@/lib/viewing-dates";
import { dateKey } from "./display-date";
export const size = 30;
export function pageNumbers(page: number, total: number) {
  const last = Math.max(1, Math.ceil(total / size));
  return [...new Set([1, page - 1, page, page + 1, last])]
    .filter((p) => p >= 1 && p <= last)
    .sort((a, b) => a - b);
}
export function distribution(values: number[]) {
  const bins = Array<number>(10).fill(0);
  let sum = 0,
    count = 0;
  for (const n of values)
    if (Number.isInteger(n * 2) && n >= 0.5 && n <= 5) {
      bins[n * 2 - 1] = (bins[n * 2 - 1] ?? 0) + 1;
      sum += n;
      count++;
    }
  return { bins, count, average: count ? sum / count : null };
}
export function closeMatch(text: string, query: string) {
  const normal = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i").trim();
  const a = normal(text),
    b = normal(query);
  if (!b) return false;
  if (a.includes(b)) return true;
  if (b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    n = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++n > 1) return false;
    if (a.length === b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2;
      j += 2;
      continue;
    }
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return n + (a.length - i) + (b.length - j) <= 1;
}

import type { VaultEntry } from "./api";
import type { Film } from "./types";
import { buildTaste, scoreCandidate } from "./recommend";
export function together(first: VaultEntry[], second: VaultEntry[], catalogue: Film[]) {
  const seen = new Set([...first, ...second].map((e) => e.film.ref));
  const rated = new Map(first.map((e) => [e.film.ref, e.rating]));
  const shared = second.filter((e) => rated.has(e.film.ref));
  const pairs = shared.flatMap((e) => {
    const x = rated.get(e.film.ref);
    return e.rating != null && x != null ? [1 - Math.abs(x - e.rating) / 4.5] : [];
  });
  const taste = (rows: VaultEntry[]) =>
    buildTaste(rows.map((e) => ({ ...e.film, rating: e.rating ?? 0 })));
  const a = taste(first),
    b = taste(second);
  let union = 0,
    overlap = 0;
  for (const genre of new Set([...a.genres.keys(), ...b.genres.keys()])) {
    const left = a.genres.get(genre) ?? 0,
      right = b.genres.get(genre) ?? 0;
    overlap += Math.min(left, right);
    union += Math.max(left, right);
  }
  const similarity = pairs.length ? pairs.reduce((x, y) => x + y, 0) / pairs.length : null;
  const genres = union && a.genres.size && b.genres.size ? overlap / union : null;
  const value =
    similarity === null ? genres : genres === null ? similarity : 0.65 * similarity + 0.35 * genres;
  const picks = catalogue
    .filter((f) => !seen.has(f.ref))
    .map((f) => ({
      f,
      match: Math.min(scoreCandidate(a, f)?.match ?? 0, scoreCandidate(b, f)?.match ?? 0),
    }))
    .filter((x) => x.match > 0)
    .sort((x, y) => y.match - x.match)
    .slice(0, 10)
    .map((x) => x.f);
  return {
    comparisons: shared.map((e) => ({
      film: e.film,
      mine: rated.get(e.film.ref) ?? null,
      theirs: e.rating,
    })),
    shared: shared.length,
    score: value === null ? null : Math.round(100 * value),
    picks,
  };
}
export function wrapped(entries: VaultEntry[], year: number) {
  const today = dateKey(new Date());
  const rows = entries.filter(
    (e) => e.watchedOn?.startsWith(year + "-") && validViewingDay(e.watchedOn, today),
  );
  const unique = [...new Map(rows.map((r) => [r.film.ref, r])).values()];
  const monthly = Array.from(
    { length: 12 },
    (_, i) => rows.filter((r) => Number(r.watchedOn?.slice(5, 7)) === i + 1).length,
  );
  const ranked = (items: string[]): [string, number][] => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
    return [...counts]
      .filter(([name]) => !!name.trim())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const top = (items: string[]) => ranked(items)[0]?.[0] ?? "—";
  const actors = ranked(unique.flatMap((r) => [...new Set(r.film.cast)])).slice(0, 5);
  const directors = ranked(unique.flatMap((r) => [...new Set(r.film.directors)])).slice(0, 5);
  return {
    actors,
    directors,
    count: rows.length,
    unique: unique.length,
    monthly,
    activeDays: new Set(rows.map((r) => r.watchedOn)).size,
    minutes: rows.reduce((n, r) => n + (r.film.runtime ?? 0), 0),
    genre: top(rows.flatMap((r) => r.film.genres)),
    director: top(rows.flatMap((r) => r.film.directors)),
    actor: top(rows.flatMap((r) => r.film.cast)),
    month: top(rows.map((r) => r.watchedOn!.slice(5, 7))),
    best: unique
      .filter((r) => r.rating !== null)
      .sort((a, b) => b.rating! - a.rating!)
      .slice(0, 5)
      .map((r) => r.film),
  };
}

export function viewings(rows: VaultEntry[], extra: Record<string, string[]>) {
  return rows.flatMap((row) => [
    row,
    ...datesFor(row.watchedOn, extra[row.film.ref]).map((watchedOn) => ({ ...row, watchedOn })),
  ]);
}
export function filterLibrary(
  rows: VaultEntry[],
  query: string,
  genre: string,
  sort: string,
  minimum: number,
  year: string,
  aliases: ReadonlyMap<string, string> = new Map(),
) {
  const norm = (v: string) =>
    v.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");
  const needle = norm(query.trim());
  return rows
    .filter(
      ({ film: f, rating }) =>
        (!needle ||
          norm([f.title, aliases.get(f.ref) ?? "", ...f.directors, ...f.cast].join(" ")).includes(
            needle,
          )) &&
        (!genre || f.genres.includes(genre)) &&
        (!year || f.year === Number(year)) &&
        (!minimum || (rating ?? 0) >= minimum),
    )
    .sort((a, b) => {
      const date = (b.addedAt ?? b.watchedOn ?? "").localeCompare(a.addedAt ?? a.watchedOn ?? "");
      return (
        (sort === "name"
          ? a.film.title.localeCompare(b.film.title)
          : sort === "old"
            ? -date
            : sort === "score"
              ? (b.rating ?? 0) - (a.rating ?? 0)
              : sort === "year"
                ? (b.film.year ?? 0) - (a.film.year ?? 0)
                : date) || a.film.ref.localeCompare(b.film.ref)
      );
    });
}
export function monthGrid(month: string) {
  const start = new Date(month + "-01T12:00:00");
  const total = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const offset = (start.getDay() + 6) % 7;
  return Array.from({ length: offset + total }, (_, i) =>
    i < offset ? "" : month + "-" + String(i - offset + 1).padStart(2, "0"),
  );
}

export function rotatePicks<T extends { ref: string }>(
  films: T[],
  hidden: string[],
  offset: number,
  limit: number,
) {
  const allowed = films.filter((f) => !hidden.includes(f.ref));
  if (!allowed.length) return [];
  const i = offset % allowed.length;
  return [...allowed.slice(i), ...allowed.slice(0, i)].slice(0, limit);
}
