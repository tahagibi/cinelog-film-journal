// Browser data access. Every call runs as the signed-in member; the database's
// access rules decide what comes back.
import { supabase } from "@/integrations/supabase/client";
import { rankTrending, TRENDING_WINDOW_DAYS } from "./trending";
import { rowToFilm, toReviewItem, type Film, type FilmStats, type Profile, type ReviewItem } from "./types";
import { suggestUsername } from "./username";

function fail(error: { message: string } | null, fallback: string): never | void {
  if (error) {
    console.error(fallback, error.message);
    throw new Error(fallback);
  }
}

// ---------- profiles ----------
export async function ensureProfile(user: {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}): Promise<Profile> {
  const found = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
  fail(found.error, "Could not load your profile.");
  if (found.data) return found.data;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          user_id: user.id,
          username: suggestUsername(user.name ?? user.email, user.id, attempt),
          display_name: (user.name ?? user.email?.split("@")[0] ?? "Film lover").slice(0, 60),
          avatar_url: user.image ?? null,
        },
        { onConflict: "user_id", ignoreDuplicates: false },
      )
      .select("*")
      .single();
    if (data) return data;
    if (error?.code !== "23505") break;
  }
  throw new Error("Could not set up your profile.");
}

export async function getProfileByUsername(username: string) {
  const { data, error } = await supabase.from("profiles").select("*").eq("username", username).maybeSingle();
  fail(error, "Could not load this profile.");
  return data;
}

export async function updateProfile(
  userId: string,
  patch: { display_name: string; username: string; bio: string; is_private: boolean },
) {
  const { error } = await supabase.from("profiles").update(patch).eq("user_id", userId);
  if (error?.code === "23505") throw new Error("That username is taken.");
  fail(error, "Could not save your profile.");
}

export async function searchProfiles(q: string) {
  const term = q.replace(/[%_\\,()]/g, " ").trim();
  if (!term) return [];
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .or(`display_name.ilike.%${term}%,username.ilike.%${term}%`)
    .order("display_name")
    .limit(20);
  fail(error, "Could not search people.");
  return data ?? [];
}

export async function suggestedProfiles(limit: number) {
  const { data, error } = await supabase.rpc("suggested_profiles", { lim: limit });
  fail(error, "Could not load suggestions.");
  return data ?? [];
}

export async function profileCounts(userId: string) {
  const { data, error } = await supabase.rpc("profile_counts", { target: userId });
  fail(error, "Could not load follower counts.");
  return data?.[0] ?? { followers: 0, following: 0 };
}

// ---------- follows ----------
export type FollowState = "none" | "pending" | "accepted";

export async function myFollowLinks(me: string) {
  const { data, error } = await supabase
    .from("follows")
    .select("following_id, status")
    .eq("follower_id", me)
    .limit(1000);
  fail(error, "Could not load who you follow.");
  return data ?? [];
}

export async function follow(me: string, target: string) {
  const { error } = await supabase.from("follows").insert({ follower_id: me, following_id: target });
  if (error?.code === "23505") return;
  fail(error, "Could not follow.");
}

export async function unfollow(me: string, target: string) {
  const { error } = await supabase.from("follows").delete().eq("follower_id", me).eq("following_id", target);
  fail(error, "Could not unfollow.");
}

export async function pendingRequests(me: string) {
  const { data, error } = await supabase
    .from("follows")
    .select("created_at, follower:profiles!follows_follower_id_fkey(*)")
    .eq("following_id", me)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  fail(error, "Could not load follow requests.");
  return (data ?? []).flatMap((r) => (r.follower ? [{ createdAt: r.created_at, profile: r.follower }] : []));
}

export async function answerRequest(me: string, follower: string, approve: boolean) {
  const q = approve
    ? supabase.from("follows").update({ status: "accepted" }).eq("following_id", me).eq("follower_id", follower)
    : supabase.from("follows").delete().eq("following_id", me).eq("follower_id", follower);
  const { error } = await q;
  fail(error, "Could not update that request.");
}

// ---------- vault ----------
export async function getUserFilm(me: string, filmId: string) {
  const { data, error } = await supabase
    .from("user_films")
    .select("*")
    .eq("user_id", me)
    .eq("film_id", filmId)
    .maybeSingle();
  fail(error, "Could not load your log for this film.");
  return data;
}

export async function saveUserFilm(
  me: string,
  filmId: string,
  patch: { watched?: boolean; watched_on?: string | null; rating?: number | null; on_watchlist?: boolean },
) {
  const { error } = await supabase
    .from("user_films")
    .upsert({ user_id: me, film_id: filmId, ...patch, updated_at: new Date().toISOString() });
  fail(error, "Could not save that.");
}

export type VaultEntry = { film: Film; watchedOn: string | null; rating: number | null; hasNote: boolean };

export async function listWatched(userId: string, limit = 500): Promise<VaultEntry[]> {
  const { data, error } = await supabase
    .from("user_films")
    .select("watched_on, rating, created_at, film:films(*)")
    .eq("user_id", userId)
    .eq("watched", true)
    .order("watched_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("film_id")
    .limit(limit);
  fail(error, "Could not load these films.");
  return (data ?? []).flatMap((r) =>
    r.film
      ? [{ film: rowToFilm(r.film), watchedOn: r.watched_on, rating: r.rating === null ? null : Number(r.rating), hasNote: false }]
      : [],
  );
}

export async function listMyVault(me: string): Promise<VaultEntry[]> {
  const [entries, notes] = await Promise.all([
    listWatched(me),
    supabase.from("film_notes").select("film_id").eq("user_id", me).limit(1000),
  ]);
  fail(notes.error, "Could not load your notes.");
  const noted = new Set((notes.data ?? []).map((n) => n.film_id));
  return entries.map((e) => ({ ...e, hasNote: noted.has(e.film.id ?? "") }));
}

export async function listWatchlist(me: string): Promise<Film[]> {
  const { data, error } = await supabase
    .from("user_films")
    .select("updated_at, film:films(*)")
    .eq("user_id", me)
    .eq("on_watchlist", true)
    .order("updated_at", { ascending: false })
    .order("film_id")
    .limit(500);
  fail(error, "Could not load your watchlist.");
  return (data ?? []).flatMap((r) => (r.film ? [rowToFilm(r.film)] : []));
}

export async function getNote(me: string, filmId: string) {
  const { data, error } = await supabase
    .from("film_notes")
    .select("body")
    .eq("user_id", me)
    .eq("film_id", filmId)
    .maybeSingle();
  fail(error, "Could not load your notes.");
  return data?.body ?? "";
}

export async function saveNote(me: string, filmId: string, body: string) {
  const { error } = body.trim()
    ? await supabase
        .from("film_notes")
        .upsert({ user_id: me, film_id: filmId, body, updated_at: new Date().toISOString() })
    : await supabase.from("film_notes").delete().eq("user_id", me).eq("film_id", filmId);
  fail(error, "Could not save your notes.");
}

export async function filmStats(year: number | null): Promise<FilmStats> {
  const { data, error } = await supabase.rpc("film_stats", year === null ? {} : { p_year: year });
  fail(error, "Could not load your stats.");
  return data as unknown as FilmStats;
}

// ---------- reviews ----------
export async function circleFeed(followingIds: string[], limit: number): Promise<ReviewItem[]> {
  if (followingIds.length === 0) return [];
  const { data, error } = await supabase
    .from("review_feed")
    .select("*")
    .in("user_id", followingIds)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(limit);
  fail(error, "Could not load your feed.");
  return (data ?? []).map(toReviewItem);
}

export async function communityFeed(limit: number): Promise<ReviewItem[]> {
  const { data, error } = await supabase
    .from("review_feed")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id")
    .limit(limit);
  fail(error, "Could not load community reviews.");
  return (data ?? []).map(toReviewItem);
}

export async function trendingReviews(limit: number): Promise<ReviewItem[]> {
  const since = new Date(Date.now() - TRENDING_WINDOW_DAYS * 864e5).toISOString();
  const { data, error } = await supabase
    .from("review_feed")
    .select("*")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(300);
  fail(error, "Could not load trending reviews.");
  return rankTrending((data ?? []).map(toReviewItem), new Date(), limit);
}

export async function reviewsWhere(column: "film_id" | "user_id", value: string): Promise<ReviewItem[]> {
  const { data, error } = await supabase
    .from("review_feed")
    .select("*")
    .eq(column, value)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(100);
  fail(error, "Could not load reviews.");
  return (data ?? []).map(toReviewItem);
}

export async function getReview(id: string): Promise<ReviewItem | null> {
  const { data, error } = await supabase.from("review_feed").select("*").eq("id", id).maybeSingle();
  fail(error, "Could not load this review.");
  return data ? toReviewItem(data) : null;
}

export async function saveReview(
  me: string,
  filmId: string,
  input: { rating: number; body: string; contains_spoilers: boolean },
) {
  const { data, error } = await supabase
    .from("reviews")
    .upsert(
      { user_id: me, film_id: filmId, ...input, updated_at: new Date().toISOString() },
      { onConflict: "user_id,film_id" },
    )
    .select("id")
    .single();
  fail(error, "Could not post your review.");
  // A review means the film was watched: log it with the same rating.
  const existing = await getUserFilm(me, filmId);
  await saveUserFilm(me, filmId, {
    watched: true,
    rating: input.rating,
    on_watchlist: false,
    watched_on: existing?.watched_on ?? new Date().toLocaleDateString("sv"),
  });
  return data!.id;
}

export async function deleteReview(id: string) {
  const { error } = await supabase.from("reviews").delete().eq("id", id);
  fail(error, "Could not delete this review.");
}

export async function setLike(me: string, reviewId: string, liked: boolean) {
  const { error } = liked
    ? await supabase.from("review_likes").upsert({ review_id: reviewId, user_id: me }, { onConflict: "review_id,user_id", ignoreDuplicates: true })
    : await supabase.from("review_likes").delete().eq("review_id", reviewId).eq("user_id", me);
  fail(error, "Could not update your like.");
}

export async function setHelpful(me: string, reviewId: string, stars: number | null) {
  const { error } =
    stars === null
      ? await supabase.from("review_ratings").delete().eq("review_id", reviewId).eq("user_id", me)
      : await supabase.from("review_ratings").upsert({ review_id: reviewId, user_id: me, stars });
  fail(error, "Could not save your rating.");
}

export async function listComments(reviewId: string) {
  const { data, error } = await supabase
    .from("review_comments")
    .select("id, body, created_at, user_id, author:profiles(username, display_name, avatar_url)")
    .eq("review_id", reviewId)
    .order("created_at")
    .order("id")
    .limit(500);
  fail(error, "Could not load comments.");
  return data ?? [];
}

export async function addComment(me: string, reviewId: string, body: string) {
  const { error } = await supabase.from("review_comments").insert({ review_id: reviewId, user_id: me, body });
  fail(error, "Could not post your comment.");
}

export async function deleteComment(id: string) {
  const { error } = await supabase.from("review_comments").delete().eq("id", id);
  fail(error, "Could not delete that comment.");
}
