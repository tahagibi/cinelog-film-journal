import type { FilmLite } from "./types";

export const categories = [
  "Trending",
  "Popular",
  "Top rated",
  "Now playing",
  "Coming soon",
] as const;
export type Category = (typeof categories)[number];
export type PickFilm = FilmLite & { genres: string[]; score: number | null; match?: number | null };

export function filterFilms(films: PickFilm[], genre: string, year: string, minimum: number) {
  return films.filter(
    (f) =>
      (!genre || f.genres.includes(genre)) &&
      (!year || f.year === Number(year)) &&
      (!minimum || (f.score !== null && f.score >= minimum)),
  );
}

// Catalogue scores use only reviews visible to the current member.
export function cataloguePicks(
  films: (FilmLite & { genres: string[] })[],
  reviews: { film_id: string; rating: number; created_at: string }[],
  category: Category,
  now: number,
) {
  const totals = new Map<string, { sum: number; count: number; recent: number }>();
  for (const r of reviews) {
    const row = totals.get(r.film_id) ?? { sum: 0, count: 0, recent: 0 };
    row.sum += Number(r.rating);
    row.count++;
    row.recent += 1 / (1 + Math.max(0, now - Date.parse(r.created_at)) / 86400000);
    totals.set(r.film_id, row);
  }
  const items = films.map((f) => {
    const r = totals.get(f.ref);
    return { ...f, score: r ? r.sum / r.count : null };
  });
  const rank = (f: PickFilm) =>
    category === "Top rated"
      ? (f.score ?? 0)
      : category === "Popular"
        ? (totals.get(f.ref)?.count ?? 0)
        : (totals.get(f.ref)?.recent ?? 0);
  return items.sort((a, b) => rank(b) - rank(a));
}
export const TMDB_GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

// Genre choices supported by both the TV API and our bilingual genre dictionary.
export const seriesGenres = [28, 12, 16, 35, 80, 99, 18, 10751, 14, 9648, 878, 10752, 37].map(
  (id) => TMDB_GENRES[id]!,
);

// Exhaust unseen matches across pages before beginning another round.
export function randomPick(items: PickFilm[], history: string[], previous: string, more: boolean) {
  const used = new Set(history);
  const fresh = items.filter((film) => !used.has(film.ref) && film.ref !== previous);
  if (!fresh.length && (more || !items.length)) return null;
  const pool = fresh.length
    ? fresh
    : items.length > 1
      ? items.filter((f) => f.ref !== previous)
      : items;
  const ref = pool[Math.floor(Math.random() * pool.length)]!.ref;
  return { ref, history: fresh.length ? [...history, ref] : [ref], remaining: pool.length - 1 };
}
