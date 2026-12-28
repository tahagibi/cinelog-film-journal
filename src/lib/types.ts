import type { Database, Tables } from "@/integrations/supabase/types";

export type Profile = Tables<"profiles">;
export type FilmRow = Tables<"films">;
export type UserFilm = Tables<"user_films">;

/** A film as the app shows it. `id` is null for a TMDB film nobody has picked yet. */
export type Film = {
  id: string | null;
  tmdbRef?: string;
  /** Catalogue id, or `tmdb-<number>` for a film not yet in the shared catalogue. */
  ref: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  overview: string;
  runtime: number | null;
  genres: string[];
  directors: string[];
  cast: string[];
};

export type FilmLite = Pick<Film, "ref" | "title" | "year" | "posterUrl" | "tmdbRef">;

export type Recommendation = FilmLite & {
  match: number | null;
  reason: string | null;
  weeklyRank?: number;
  genres?: string[];
  director?: string;
  evidence?: {
    kind: "cast" | "directors" | "genres";
    name: string;
    title?: string;
    crewOnly?: boolean;
  };
};

type FeedRow = Database["public"]["Views"]["review_feed"]["Row"];

export type ReviewItem = {
  id: string;
  userId: string;
  filmId: string;
  rating: number;
  body: string;
  containsSpoilers: boolean;
  createdAt: string;
  filmTitle: string;
  filmYear: number | null;
  filmPosterUrl: string | null;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  likeCount: number;
  commentCount: number;
  helpfulAvg: number | null;
  helpfulCount: number;
  likedByMe: boolean;
  myHelpful: number | null;
};

export function toReviewItem(r: FeedRow): ReviewItem {
  return {
    id: r.id ?? "",
    userId: r.user_id ?? "",
    filmId: r.film_id ?? "",
    rating: Number(r.rating ?? 0),
    body: r.body ?? "",
    containsSpoilers: r.contains_spoilers ?? false,
    createdAt: r.created_at ?? new Date(0).toISOString(),
    filmTitle: r.film_title ?? "",
    filmYear: r.film_year,
    filmPosterUrl: r.film_poster_url,
    authorName: r.author_name ?? "",
    authorUsername: r.author_username ?? "",
    authorAvatarUrl: r.author_avatar_url,
    likeCount: r.like_count ?? 0,
    commentCount: r.comment_count ?? 0,
    helpfulAvg: r.helpful_avg === null ? null : Number(r.helpful_avg),
    helpfulCount: r.helpful_count ?? 0,
    likedByMe: r.liked_by_me ?? false,
    myHelpful: r.my_helpful,
  };
}

export function rowToFilm(f: FilmRow): Film {
  return {
    id: f.id,
    ...(f.source === "tmdb" ? { tmdbRef: "tmdb-" + f.source_id } : {}),
    ref: f.id,
    title: f.title,
    year: f.year,
    posterUrl: f.poster_url,
    overview: f.overview,
    runtime: f.runtime,
    genres: f.genres,
    directors: f.directors,
    cast: f.cast_names,
  };
}

export type FilmStats = {
  watched: number;
  avg_rating: number | null;
  genres: { genre: string; count: number }[];
  per_year: { year: number; count: number }[];
  ratings: { rating: number; count: number }[];
};
