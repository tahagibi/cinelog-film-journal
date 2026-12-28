// Rule-based recommendations: a film scores by how much its genres, directors and
// cast overlap with the films the member rated highly (4 stars or more).

export const HIGH_RATING = 4;
const WEIGHTS = { genre: 0.5, director: 0.3, cast: 0.2 } as const;

export type RatedFilm = { rating: number; genres: string[]; directors: string[]; cast: string[] };
export type Candidate = { ref: string; genres: string[]; directors: string[]; cast: string[] };
export type Taste = {
  genres: Map<string, number>;
  directors: Map<string, number>;
  cast: Map<string, number>;
};
export type Scored<T extends Candidate> = { film: T; match: number; reason: string };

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
): { match: number; reason: string } | null {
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
  return { match: Math.min(99, Math.round(60 + 39 * raw)), reason };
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
  return out
    .sort((a, b) => b.match - a.match || a.film.ref.localeCompare(b.film.ref))
    .slice(0, limit);
}
