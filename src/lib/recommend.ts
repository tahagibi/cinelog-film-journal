import type { Recommendation } from "./types";
// Rule-based recommendations: a film scores by how much its genres, directors and
// cast overlap with the films the member rated highly (4 stars or more).

export const HIGH_RATING = 4;
const WEIGHTS = { genre: 0.5, director: 0.3, cast: 0.2 } as const;

export type RatedFilm = {
  title?: string;
  rating: number;
  genres: string[];
  directors: string[];
  cast: string[];
};
export type Candidate = { ref: string; genres: string[]; directors: string[]; cast: string[] };
export type Taste = {
  genres: Map<string, number>;
  directors: Map<string, number>;
  cast: Map<string, number>;
};
export type Scored<T extends Candidate> = {
  film: T;
  match: number;
  reason: string;
  evidence: NonNullable<Recommendation["evidence"]>;
};

function bump(map: Map<string, number>, keys: string[], by: number) {
  for (const k of keys) map.set(k, (map.get(k) ?? 0) + by);
}

function normalise(map: Map<string, number>) {
  const max = Math.max(0, ...map.values());
  if (max > 0) for (const [k, v] of map) map.set(k, v / max);
}

/** Only films rated 4+ shape the taste; a 5 counts twice as much as a 4. */
export function buildTaste(rated: RatedFilm[]): Taste {
  const taste: Taste = { genres: new Map(), directors: new Map(), cast: new Map() };
  for (const f of rated) {
    if (f.rating < HIGH_RATING) continue;
    const w = 1 + (f.rating - HIGH_RATING);
    bump(taste.genres, f.genres, w);
    bump(taste.directors, f.directors, w);
    bump(taste.cast, f.cast, w);
  }
  normalise(taste.genres);
  normalise(taste.directors);
  normalise(taste.cast);
  return taste;
}

export function hasTaste(t: Taste) {
  return t.genres.size + t.directors.size + t.cast.size > 0;
}

function best(map: Map<string, number>, keys: string[]): [string | null, number] {
  let name: string | null = null;
  let score = 0;
  for (const k of keys) {
    const v = map.get(k) ?? 0;
    if (v > score) [name, score] = [k, v];
  }
  return [name, score];
}

/** Returns null when the film shares nothing with the member's taste. */
export function scoreCandidate(
  taste: Taste,
  c: Candidate,
): { match: number; reason: string; evidence: NonNullable<Recommendation["evidence"]> } | null {
  const genreScore = c.genres.length
    ? c.genres.reduce((sum, g) => sum + (taste.genres.get(g) ?? 0), 0) / c.genres.length
    : 0;
  const [topGenre] = best(taste.genres, c.genres);
  const [director, directorScore] = best(taste.directors, c.directors);
  const [actor, castScore] = best(taste.cast, c.cast);
  const raw =
    WEIGHTS.genre * genreScore + WEIGHTS.director * directorScore + WEIGHTS.cast * castScore;
  if (raw <= 0) return null;
  const reason = director
    ? `Directed by ${director}`
    : actor
      ? `With ${actor}`
      : `More ${topGenre ?? "films"} like your favourites`;
  return {
    match: Math.min(99, Math.round(60 + 39 * raw)),
    reason,
    evidence: director
      ? { kind: "directors", name: director }
      : actor
        ? { kind: "cast", name: actor }
        : { kind: "genres", name: topGenre! },
  };
}

export function recommend<T extends Candidate>(
  rated: RatedFilm[],
  candidates: T[],
  excludeRefs: Set<string>,
  limit: number,
): Scored<T>[] {
  const taste = buildTaste(rated);
  const out: Scored<T>[] = [];
  for (const film of candidates) {
    if (excludeRefs.has(film.ref)) continue;
    const s = scoreCandidate(taste, film);
    if (s) out.push({ film, ...s });
  }
  const favourites = rated
    .filter((f) => f.rating >= HIGH_RATING)
    .sort((a, b) => b.rating - a.rating);
  return out
    .sort((a, b) => b.match - a.match || a.film.ref.localeCompare(b.film.ref))
    .slice(0, limit)
    .map((item) => {
      const { kind, name } = item.evidence;
      const source = favourites.find((f) => f[kind].includes(name));
      return {
        ...item,
        evidence: { ...item.evidence, ...(source?.title ? { title: source.title } : {}) },
      };
    });
}

export function weeklyPicks<T extends { ref: string }>(
  films: T[],
  seen: Set<string>,
  limit: number,
) {
  return films
    .map((film, index) => ({ film, weeklyRank: index + 1 }))
    .filter(({ film }) => !seen.has(film.ref))
    .slice(0, limit);
}

export function recommendationWhy(
  f: Partial<Recommendation>,
  tr: boolean,
  t: (key: string) => string,
) {
  const e = f.evidence;
  if (e) {
    const label =
      e.kind === "genres"
        ? tr
          ? "Ortak tür"
          : "Shared genre"
        : e.kind === "cast"
          ? tr
            ? "Ortak oyuncu"
            : "Shared actor"
          : e.crewOnly
            ? tr
              ? "Film ekibinde"
              : "On the crew"
            : tr
              ? "Ortak yönetmen"
              : "Shared director";
    return [
      e.title && (tr ? e.title + " filmini beğendin." : "You liked " + e.title + "."),
      label + " · " + (e.kind === "genres" ? t(e.name) : e.name),
    ]
      .filter(Boolean)
      .join(" ");
  }
  const genres = f.genres?.slice(0, 2).map((g) => t(g)) ?? [];
  if (f.weeklyRank)
    return [
      tr
        ? "TMDB haftalık trendlerinde " + f.weeklyRank + ". sırada"
        : "#" + f.weeklyRank + " on TMDB this week",
      ...genres,
    ].join(" · ");
  return [
    tr ? "Arşivinde olmayan bir film" : "Outside your watched films",
    f.director,
    f.year,
    ...genres,
  ]
    .filter(Boolean)
    .join(" · ");
}
