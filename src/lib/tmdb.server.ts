// Server-only TMDB access. The key lives in the TMDB_API_KEY secret; until it is set
// the app searches its own shared catalogue instead.
import type { Film } from "./types";
import { turkishRelease, type ReleaseDateRow } from "./release-reminders";

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/w500";

import { TMDB_GENRES, type Category } from "./discovery";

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
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    console.error(`TMDB request failed [${res.status}] ${path}: ${await res.text()}`);
    throw new Error(`TMDB request failed (${res.status})`);
  }
  const data = await res.json();
  if (path.includes("/tv/") || path.endsWith("/tv")) {
    if (path.endsWith("/videos")) return data as T;
    if (Array.isArray(data.results)) data.results = data.results.map(normalizeSeries);
    else if (path.startsWith("/tv/") && !path.endsWith("/videos"))
      return normalizeSeries(data) as T;
  }
  return data as T;
}

// Keep TV identifiers separate from movies throughout the shared catalogue.
const tvGenres: Record<number, number[]> = {
  10759: [28, 12],
  10765: [878, 14],
  10768: [10752],
  10762: [10751],
};
function normalizeSeries(item: {
  name?: string;
  original_name?: string;
  first_air_date?: string;
  episode_run_time?: number[];
  genre_ids?: number[];
  created_by?: Person[];
  genres?: { id: number; name: string }[];
}) {
  return {
    ...item,
    series: true,
    title: item.name,
    original_title: item.original_name,
    release_date: item.first_air_date,
    runtime: item.episode_run_time?.[0] ?? null,
    genre_ids: item.genre_ids?.flatMap((id) => tvGenres[id] ?? [id]),
    genres: item.genres?.flatMap(
      (g) => tvGenres[g.id]?.map((id) => ({ id, name: TMDB_GENRES[id]! })) ?? [g],
    ),
  };
}
function mediaKey(raw: number | string) {
  const tv = String(raw).startsWith("tv-"),
    id = Number(tv ? String(raw).slice(3) : raw);
  if (!Number.isSafeInteger(id) || id < 1) throw Error("Invalid catalogue key");
  return { tv, id, base: (tv ? "/tv/" : "/movie/") + id };
}
type TmdbListItem = {
  series?: boolean;
  number_of_seasons?: number;
  number_of_episodes?: number;
  popularity?: number;
  vote_average?: number;
  vote_count?: number;
  adult?: boolean;
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  overview?: string;
  genre_ids?: number[];
};
type TmdbList = { total_pages?: number; results: TmdbListItem[] };

const yearOf = (d?: string) => (d && d.length >= 4 ? Number(d.slice(0, 4)) : null);
const poster = (p?: string | null) => (p ? IMG + p : null);

export type TmdbCandidate = Film & { tmdbId: number };

function listItemToFilm(m: TmdbListItem): TmdbCandidate {
  return {
    tmdbId: m.id,
    id: null,
    ref: `tmdb-${m.series ? "tv-" : ""}${m.id}`,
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

const paths: Record<Category, string> = {
  Trending: "/trending/movie/week",
  Popular: "/movie/popular",
  "Top rated": "/movie/top_rated",
  "Now playing": "/movie/now_playing",
  "Coming soon": "/movie/upcoming",
};
export async function searchMovies(
  query: string,
  category: Category,
  page: number,
  language = "en-US",
  genre = "",
  series = false,
) {
  const params: Record<string, string> = { page: String(page), language };
  const genreId = genre ? genreIdByName(genre) : null;
  let path = paths[category];
  if (query) {
    path = "/search/movie";
    params["query"] = query;
    params["include_adult"] = "false";
  } else if (
    genreId &&
    (category === "Trending" || category === "Popular" || category === "Top rated")
  ) {
    path = "/discover/movie";
    params["with_genres"] = String(genreId);
    params["include_adult"] = "false";
    params["sort_by"] = category === "Top rated" ? "vote_average.desc" : "popularity.desc";
    if (category === "Top rated") params["vote_count.gte"] = "200";
  } else if (category === "Now playing" || category === "Coming soon") params["region"] = "TR";
  if (series) {
    path = path.replace("/movie", "/tv");
    if (genreId && params["with_genres"]) {
      const mapped = Object.entries(tvGenres)
        .filter(([, ids]) => ids.includes(genreId))
        .map(([key]) => key);
      if (mapped.length) params["with_genres"] = mapped.join("|");
    }
  }
  const data = await tmdb<TmdbList>(path, params);
  const results = data.results
    .filter((m) => !m.adult && (!genreId || m.genre_ids?.includes(genreId)))
    .map((m) => {
      const { ref, title, year, posterUrl, genres } = listItemToFilm(m);
      return {
        ref,
        title,
        year,
        posterUrl,
        genres,
        score: m.vote_count && m.vote_average != null ? m.vote_average / 2 : null,
      };
    });
  return { results, more: page < Math.min(data.total_pages ?? 1, 500) };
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
  adult?: boolean;
  created_by?: Person[];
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
export async function movieDetails(tmdbId: number | string) {
  const { id, tv, base } = mediaKey(tmdbId);
  const m = await tmdb<TmdbDetails>(base, { append_to_response: "credits" });
  if (m.id !== id || m.adult || !m.title) throw Error("Unavailable title");
  const directors = tv
    ? (m.created_by ?? []).slice(0, 3)
    : (m.credits?.crew ?? []).filter((c) => c.job === "Director").slice(0, 3);
  const cast = (m.credits?.cast ?? []).slice(0, 6);
  return {
    source: "tmdb" as const,
    source_id: (tv ? "tv-" : "") + m.id,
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

type Person = {
  id: number;
  name: string;
  profile_path?: string | null;
  job?: string;
  character?: string;
  adult?: boolean;
};
type Video = { key: string; type: string; site: string; official?: boolean };
type Provider = { provider_name: string; logo_path: string };
type Offers = {
  link?: string;
  flatrate?: Provider[];
  free?: Provider[];
  ads?: Provider[];
  rent?: Provider[];
  buy?: Provider[];
};
type Extended = TmdbListItem & {
  original_title?: string;
  release_dates?: { results: ReleaseDateRow[] };
  backdrop_path?: string | null;
  credits?: { cast: Person[]; crew: Person[] };
  belongs_to_collection?: { id: number; name?: string };
  production_countries?: { iso_3166_1: string; name: string }[];
  videos?: { results: Video[] };
  "watch/providers"?: { results: { TR?: Offers } };
};
const card = (m: TmdbListItem) => {
  const { ref, title, posterUrl, year } = listItemToFilm(m);
  return {
    ref,
    title,
    posterUrl,
    year,
    score: m.vote_count && m.vote_average ? m.vote_average / 2 : null,
  };
};
const portrait = (p: Person) => ({
  id: p.id,
  name: p.name,
  photo: p.profile_path ? "https://image.tmdb.org/t/p/w185" + p.profile_path : null,
  role: p.job ?? p.character ?? "",
});
function trailer(videos: Video[]) {
  const valid = videos.filter(
    (v) => v.site === "YouTube" && v.type === "Trailer" && /^[\w-]{11}$/.test(v.key),
  );
  return (valid.find((v) => v.official) ?? valid[0])?.key ?? null;
}
// TMDB can return different neighbours per locale. Use one ranking and
// match translations by movie ID, never by position or translated title.
export async function similarFilms(raw: number | string) {
  const { base, id } = mediaKey(raw);
  const fetchList = (language: string) =>
    tmdb<TmdbList>(base + "/similar", { language, page: "1" })
      .then((data) => data.results.filter((f) => !f.adult && f.id !== id))
      .catch(() => []);
  const [english, turkish] = await Promise.all([fetchList("en-US"), fetchList("tr-TR")]);
  const localized = new Map(turkish.map((f) => [f.id, f]));
  const ranked = new Map((english.length ? english : turkish).map((f) => [f.id, f]));
  return Array.from(ranked.values(), (film) => {
    const translation = localized.get(film.id);
    return {
      ...card(film),
      trTitle: translation?.title?.trim() || film.title,
    };
  });
}
export async function extraDetails(raw: number | string, language: string) {
  const { base, id, tv } = mediaKey(raw);
  const m = await tmdb<Extended>(base, {
    language,
    append_to_response: tv
      ? "videos,credits,watch/providers"
      : "videos,credits,watch/providers,release_dates",
  });
  const group = m.belongs_to_collection?.id;
  const [parts, clip] = await Promise.all([
    group
      ? tmdb<{ parts: TmdbListItem[] }>("/collection/" + group, { language: "en-US" })
          .then((r) => r.parts)
          .catch(() => [])
      : [],
    trailer(m.videos?.results ?? []) ??
      (language === "tr-TR"
        ? tmdb<{ results: Video[] }>(base + "/videos", { language: "en-US" })
            .then((r) => trailer(r.results))
            .catch(() => null)
        : null),
  ]);
  const collectionOrder = [...new Map(parts.filter((f) => !f.adult).map((f) => [f.id, f])).values()]
    .sort(
      (a, b) =>
        (a.release_date || "9999-99-99").localeCompare(b.release_date || "9999-99-99") ||
        a.id - b.id,
    )
    .map((f) => ({ ...card(f), current: f.id === id, releaseDate: f.release_date || null }));
  const offers = m["watch/providers"]?.results.TR;
  const providers = (["flatrate", "free", "ads", "rent", "buy"] as const).flatMap((kind) =>
    (offers?.[kind] ?? []).map((p) => ({ kind, name: p.provider_name, logo: poster(p.logo_path) })),
  );
  return {
    title: m.title,
    overview: m.overview ?? "",
    seasons: m.number_of_seasons ?? null,
    episodes: m.number_of_episodes ?? null,
    originalTitle: m.original_title ?? null,
    turkeyRelease: tv ? null : turkishRelease(m.release_dates?.results),
    movieId: tv ? null : id,
    countries: (m.production_countries ?? [])
      .map((c) => c.iso_3166_1)
      .filter((c) => /^[A-Z]{2}$/.test(c)),
    collection: m.belongs_to_collection?.name ?? null,
    certification:
      m.release_dates?.results
        .find((r) => r.iso_3166_1 === "TR")
        ?.release_dates.find((d) => d.certification)?.certification ?? null,
    clip,
    providers,
    link: offers?.link?.startsWith("https://www.themoviedb.org/")
      ? offers.link
      : "https://www.themoviedb.org" + base + "/watch?locale=TR",
    backdrop: m.backdrop_path ? "https://image.tmdb.org/t/p/w1280" + m.backdrop_path : null,
    score: m.vote_count && m.vote_average ? m.vote_average : null,
    votes: m.vote_count ?? 0,
    people: [
      ...(m.credits?.crew ?? []).filter((p) => p.job === "Director"),
      ...(m.credits?.cast ?? []).slice(0, 16),
    ]
      .filter((p) => !p.adult)
      .map(portrait),
    collectionOrder,
    parts: parts
      .filter((f) => !f.adult && f.id !== id)
      .sort((a, b) =>
        (a.release_date || "9999-99-99").localeCompare(b.release_date || "9999-99-99"),
      )
      .map(card),
  };
}
// Server rechecks official TMDB release data when registering a reminder and before notifying.
export async function releaseDetails(movieId: number) {
  const { id, base } = mediaKey(movieId);
  const movie = await tmdb<Extended>(base, {
    language: "tr-TR",
    append_to_response: "release_dates",
  });
  if (movie.id !== id || movie.adult || !movie.title) throw Error("Unavailable title");
  return { title: movie.title, release_on: turkishRelease(movie.release_dates?.results) };
}

export async function findArtists(query: string, page: number, language: string) {
  const data = await tmdb<{
    results: (Person & { known_for_department: string })[];
    total_pages: number;
  }>(query ? "/search/person" : "/trending/person/week", {
    ...(query ? { query } : {}),
    page: String(page),
    language,
    include_adult: "false",
  });
  return {
    items: data.results
      .filter((p) => !p.adult)
      .map((p) => ({ ...portrait(p), department: p.known_for_department })),
    more: page < Math.min(500, data.total_pages),
  };
}
export async function artistDetails(id: number, language: string) {
  const data = await tmdb<
    Person & {
      biography: string;
      birthday: string | null;
      place_of_birth: string | null;
      movie_credits: { cast: TmdbListItem[]; crew: (TmdbListItem & { job: string })[] };
    }
  >("/person/" + id, { language, append_to_response: "movie_credits" });
  if (data.adult) return null;
  const directed = data.movie_credits.crew.filter((f) => f.job === "Director");
  const ids = new Set(directed.map((f) => f.id));
  const titles = new Map(
    [...data.movie_credits.cast, ...directed].filter((f) => !f.adult).map((f) => [f.id, f]),
  );
  return {
    ...portrait(data),
    bio: data.biography,
    born: data.birthday,
    place: data.place_of_birth,
    films: [...titles.values()].map((f) => ({
      ...card(f),
      director: ids.has(f.id),
      popularity: f.popularity ?? 0,
    })),
  };
}

type TitleTranslation = {
  iso_639_1: string;
  iso_3166_1: string;
  data: { title?: string; name?: string };
};
const nameCache = new Map<string, { until: number; value: import("./film-names").FilmNames }>();
export async function movieNames(raw: number | string) {
  const { id, base, tv } = mediaKey(raw);
  const cached = nameCache.get(base);
  if (cached && cached.until > Date.now()) return cached.value;
  const { pairTitles } = await import("./film-names");
  const movie = await tmdb<Extended & { translations?: { translations: TitleTranslation[] } }>(
    base,
    { language: "en-US", append_to_response: "translations" },
  );
  if (movie.adult || movie.id !== id) return null;
  const tr = movie.translations?.translations.find(
    (t) => t.iso_639_1 === "tr" && t.iso_3166_1 === "TR",
  );
  const value = pairTitles(
    movie.title,
    tv ? tr?.data.name : tr?.data.title,
    movie.original_title,
    poster(movie.poster_path),
  );
  if (!value.primary) return null;
  nameCache.set(base, { until: Date.now() + 6 * 60 * 60 * 1000, value });
  if (nameCache.size > 1000) nameCache.delete(nameCache.keys().next().value!);
  return value;
}
