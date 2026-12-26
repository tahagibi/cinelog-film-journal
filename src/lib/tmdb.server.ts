// Server-only TMDB access. The key lives in the TMDB_API_KEY secret; until it is set
// the app searches its own shared catalogue instead.
import type { Film } from "./types";

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/w500";

export const TMDB_GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary",
  18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music",
  9648: "Mystery", 10749: "Romance", 878: "Science Fiction", 10770: "TV Movie", 53: "Thriller",
  10752: "War", 37: "Western",
};

export function genreIdByName(name: string): number | null {
  for (const [id, n] of Object.entries(TMDB_GENRES)) if (n === name) return Number(id);
  return null;
}

export function tmdbConfigured(): boolean {
  return Boolean(process.env["TMDB_API_KEY"]);
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const key = process.env["TMDB_API_KEY"];
  if (!key) throw new Error("TMDB is not connected");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers: Record<string, string> = { accept: "application/json" };
  // A v4 read token is a JWT sent as a bearer; a v3 key goes in the query string.
  if (key.startsWith("eyJ")) headers["authorization"] = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    console.error(`TMDB request failed [${res.status}] ${path}: ${await res.text()}`);
    throw new Error(`TMDB request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

type TmdbListItem = {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  genre_ids?: number[];
};
type TmdbList = { results: TmdbListItem[] };

const yearOf = (d?: string) => (d && d.length >= 4 ? Number(d.slice(0, 4)) : null);
const poster = (p?: string | null) => (p ? IMG + p : null);

export type TmdbCandidate = Film & { tmdbId: number };

function listItemToFilm(m: TmdbListItem): TmdbCandidate {
  return {
    tmdbId: m.id,
    id: null,
    ref: `tmdb-${m.id}`,
    title: m.title,
    year: yearOf(m.release_date),
    posterUrl: poster(m.poster_path),
    overview: m.overview ?? "",
    runtime: null,
    genres: (m.genre_ids ?? []).map((g) => TMDB_GENRES[g]).filter((g): g is string => Boolean(g)),
    directors: [],
    cast: [],
  };
}

export async function searchMovies(query: string): Promise<TmdbCandidate[]> {
  const data = await tmdb<TmdbList>("/search/movie", { query, include_adult: "false" });
  return data.results.slice(0, 18).map(listItemToFilm);
}

export async function trendingMovies(): Promise<TmdbCandidate[]> {
  const data = await tmdb<TmdbList>("/trending/movie/week");
  return data.results.map(listItemToFilm);
}

export async function discoverMovies(params: Record<string, string>): Promise<TmdbCandidate[]> {
  const data = await tmdb<TmdbList>("/discover/movie", {
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": "50",
    ...params,
  });
  return data.results.map(listItemToFilm);
}

type TmdbDetails = {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  runtime?: number | null;
  genres?: { id: number; name: string }[];
  credits?: {
    cast?: { id: number; name: string; order?: number }[];
    crew?: { id: number; name: string; job?: string }[];
  };
};

/** The catalogue row for one TMDB film, ready to store. */
export async function movieDetails(tmdbId: number) {
  const m = await tmdb<TmdbDetails>(`/movie/${tmdbId}`, { append_to_response: "credits" });
  const directors = (m.credits?.crew ?? []).filter((c) => c.job === "Director").slice(0, 3);
  const cast = (m.credits?.cast ?? []).slice(0, 6);
  return {
    source: "tmdb" as const,
    source_id: String(m.id),
    title: m.title,
    year: yearOf(m.release_date),
    poster_url: poster(m.poster_path),
    overview: m.overview ?? "",
    runtime: m.runtime ?? null,
    genres: (m.genres ?? []).map((g) => g.name),
    directors: directors.map((d) => d.name),
    director_ids: directors.map((d) => d.id),
    cast_names: cast.map((c) => c.name),
    cast_ids: cast.map((c) => c.id),
  };
}
