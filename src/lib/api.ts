import { dateKey } from "./display-date";
import { parseReply } from "./threads";
// Browser data access. Every call runs as the signed-in member; the database's
// access rules decide what comes back.
import { supabase } from "@/integrations/supabase/client";
import { weeklyGrowth, rankTrending, TRENDING_WINDOW_DAYS } from "./trending";
import {
  rowToFilm,
  toReviewItem,
  type Film,
  type FilmStats,
  type Profile,
  type ReviewItem,
} from "./types";
import { USERNAME_PATTERN, suggestUsername } from "./username";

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
          username:
            attempt === 0 && user.name && USERNAME_PATTERN.test(user.name)
              ? user.name
              : suggestUsername(user.name ?? user.email, user.id, attempt),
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
  const { lookupMember } = await import("./device.functions");
  return lookupMember({ data: username });
}

export async function updateProfile(
  userId: string,
  patch:
    | {
        avatar_url?: string | null;
        display_name: string;
        username: string;
        bio: string;
      }
    | { is_private: boolean },
) {
  const { error } = await supabase.from("profiles").update(patch).eq("user_id", userId);
  if (error?.code === "23505") throw new Error("That username is taken.");
  fail(error, "Could not save your profile.");
}

export async function searchProfiles(q: string) {
  return (await memberPage(q, 0, false)).items;
}
export async function memberPage(q: string, offset: number, browse: boolean) {
  const { searchMembers } = await import("./device.functions");
  return searchMembers({ data: { q, offset, browse } });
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
  const links: { following_id: string; status: string }[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase
      .from("follows")
      .select("following_id,status")
      .eq("follower_id", me)
      .order("following_id")
      .range(start, start + 499);
    if (error) throw new Error("Could not load who you follow.");
    links.push(...data);
    if (data.length < 500) return links;
  }
}

export async function follow(me: string, target: string) {
  const { data, error } = await supabase
    .from("follows")
    .insert({ follower_id: me, following_id: target })
    .select("status,created_at")
    .single();
  if (error?.code === "23505") return;
  fail(error, "Could not follow.");
  return data;
}

export async function unfollow(me: string, target: string) {
  const { error } = await supabase
    .from("follows")
    .delete()
    .eq("follower_id", me)
    .eq("following_id", target);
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
  return (data ?? []).flatMap((r) =>
    r.follower ? [{ createdAt: r.created_at, profile: r.follower }] : [],
  );
}

export async function answerRequest(
  me: string,
  follower: string,
  approve: boolean,
  created?: string,
) {
  const q = approve
    ? supabase
        .from("follows")
        .update({ status: "accepted" })
        .eq("following_id", me)
        .eq("follower_id", follower)
    : supabase.from("follows").delete().eq("following_id", me).eq("follower_id", follower);
  q.eq("status", "pending");
  if (created) q.eq("created_at", created);
  const { error, data } = await q.select("follower_id");
  fail(error, "Could not update that request.");
  return !!data?.length;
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
  patch: {
    watched?: boolean;
    watched_on?: string | null;
    rating?: number | null;
    on_watchlist?: boolean;
  },
) {
  const { error } = await supabase
    .from("user_films")
    .upsert({ user_id: me, film_id: filmId, ...patch, updated_at: new Date().toISOString() });
  fail(error, "Could not save that.");
}

export type VaultEntry = {
  addedAt?: string;
  film: Film;
  watchedOn: string | null;
  rating: number | null;
  hasNote: boolean;
};

export async function listWatched(userId: string, limit = 500): Promise<VaultEntry[]> {
  const { data, error } = await supabase
    .from("user_films")
    .select("watched_on, rating, created_at, film:films!inner(*)")
    .eq("film.source", "tmdb")
    .eq("user_id", userId)
    .eq("watched", true)
    .order("watched_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("film_id")
    .limit(limit);
  fail(error, "Could not load these films.");
  return (data ?? []).flatMap((r) =>
    r.film
      ? [
          {
            film: rowToFilm(r.film),
            watchedOn: r.watched_on,
            rating: r.rating === null ? null : Number(r.rating),
            hasNote: false,
          },
        ]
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
    .select("film:films!inner(*)")
    .eq("film.source", "tmdb")
    .eq("user_id", me)
    .eq("on_watchlist", true)
    .order("watchlist_added_at", { ascending: false })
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
  const now = new Date();
  const since = new Date(now.getTime() - TRENDING_WINDOW_DAYS * 864e5).toISOString();
  let best: ReviewItem[] = [];
  for (let start = 0; limit > 0; start += 300) {
    const { data, error } = await supabase
      .from("review_feed")
      .select("*")
      .gte("created_at", since)
      .lte("created_at", now.toISOString())
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, start + 299);
    fail(error, "Could not load trending reviews.");
    // A lower-ranked entry within a page cannot outrank the combined top N.
    best = rankTrending([...best, ...(data ?? []).map(toReviewItem)], now, limit);
    if (!data || data.length < 300) break;
  }
  return best;
}

export async function reviewsWhere(
  column: "film_id" | "user_id",
  value: string,
): Promise<ReviewItem[]> {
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
  editId?: string,
) {
  const values = { ...input, updated_at: new Date().toISOString() };
  const table = supabase.from("reviews");
  const change = editId
    ? table.update(values).eq("id", editId).eq("user_id", me).eq("film_id", filmId)
    : table.insert({ ...values, user_id: me, film_id: filmId });
  const { data, error } = await change.select("id").single();
  if (error?.code === "23505")
    throw new Error("You already reviewed this film. Edit it on the film page.");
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

export async function deleteReview(id: string, me: string) {
  const { error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", id)
    .eq("user_id", me)
    .select("id")
    .single();
  fail(error, "Could not delete this review.");
}

export async function setLike(me: string, reviewId: string, liked: boolean) {
  const { error } = liked
    ? await supabase
        .from("review_likes")
        .upsert(
          { review_id: reviewId, user_id: me },
          { onConflict: "review_id,user_id", ignoreDuplicates: true },
        )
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

// Schema extension for ops/review_comment_actions.sql until the next type generation.
type ReactionSchema = {
  public: {
    Tables: {
      review_comment_likes: {
        Row: { comment_id: string; user_id: string };
        Insert: { comment_id: string };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      review_comment_counts: {
        Args: { ids: string[] };
        Returns: { comment_id: string; total: number; liked: boolean }[];
      };
    };
  };
};
const reactions =
  supabase as unknown as import("@supabase/supabase-js").SupabaseClient<ReactionSchema>;
export async function editReviewComment(id: string, body: string) {
  const { error } = await supabase
    .from("review_comments")
    .update({ body })
    .eq("id", id)
    .select("id")
    .single();
  fail(error, "Could not save changes");
}
export async function likeReviewComment(id: string, liked: boolean) {
  const table = reactions.from("review_comment_likes");
  const { error } = await (liked
    ? table.insert({ comment_id: id })
    : table.delete().eq("comment_id", id));
  fail(error, "Could not save changes");
}
export async function listComments(reviewId: string, page = 0) {
  const { data, error } = await supabase
    .from("review_comments")
    .select("id, body, created_at, user_id, author:profiles(username, display_name, avatar_url)")
    .eq("review_id", reviewId)
    .order("created_at")
    .order("id")
    .range(page * 30, page * 30 + 30);
  fail(error, "Could not load comments.");
  if (!data?.length) return [];
  const counts = await reactions.rpc("review_comment_counts", { ids: data.map((c) => c.id) });
  const byId = new Map(counts.data?.map((row) => [row.comment_id, row]));
  return data.map((c) => ({
    ...c,
    likes: counts.error ? null : (byId.get(c.id)?.total ?? 0),
    liked: byId.get(c.id)?.liked ?? false,
  }));
}

export async function addComment(me: string, reviewId: string, body: string) {
  const { error } = await supabase
    .from("review_comments")
    .insert({ review_id: reviewId, user_id: me, body });
  fail(error, "Could not post your comment.");
}

export async function deleteComment(id: string) {
  const { error } = await supabase.from("review_comments").delete().eq("id", id);
  fail(error, "Could not delete that comment.");
}

export async function libraryPage(user: string, watchlist: boolean, page: number) {
  const start = (page - 1) * 30;
  const { data, count, error } = await supabase
    .from("user_films")
    .select("rating,film:films!inner(*)", { count: "exact" })
    .eq("film.source", "tmdb")
    .eq("user_id", user)
    .eq(watchlist ? "on_watchlist" : "watched", true)
    .order(watchlist ? "watchlist_added_at" : "watched_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("film_id")
    .range(start, start + 29);
  fail(error, "Could not load these films.");
  return {
    count: count ?? 0,
    items: (data ?? []).flatMap((row) =>
      row.film ? [{ film: rowToFilm(row.film), rating: row.rating }] : [],
    ),
  };
}

export async function audience(id: string) {
  const ratings: {
    user_id: string;
    rating: number;
    author: { username: string; display_name: string; avatar_url: string | null } | null;
  }[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase
      .from("user_films")
      .select("user_id,rating,author:profiles(username,display_name,avatar_url)")
      .eq("film_id", id)
      .eq("watched", true)
      .not("rating", "is", null)
      .order("user_id")
      .range(start, start + 499);
    if (error) throw new Error("Could not load ratings.");
    for (const r of data) if (r.rating !== null) ratings.push({ ...r, rating: Number(r.rating) });
    if (data.length < 500) return ratings;
  }
}
export async function reviewPage(
  options: {
    film?: string;
    author?: string;
    circle?: string[];
    term?: string;
    popular?: boolean;
    liked?: boolean;
  },
  page: number,
) {
  let q = supabase.from("review_feed").select("*");
  if (options.liked) q = q.eq("liked_by_me", true);
  if (options.film) q = q.eq("film_id", options.film);
  if (options.author) q = q.eq("user_id", options.author);
  if (options.circle) q = q.in("user_id", options.circle);
  if (options.term)
    q = q.ilike("body", "%" + options.term.replace(/[%_\\]/g, (c) => "\\" + c) + "%");
  if (options.popular)
    q = q.order("like_count", { ascending: false }).order("comment_count", { ascending: false });
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id")
    .range(page * 30, page * 30 + 30);
  fail(error, "Could not load reviews.");
  return { items: (data ?? []).slice(0, 30).map(toReviewItem), more: (data?.length ?? 0) > 30 };
}

export async function popularFilms() {
  const { data, error } = await supabase
    .from("review_feed")
    .select("film_title,film_id")
    .order("created_at", { ascending: false })
    .limit(200);
  fail(error, "Could not load reviews.");
  const counts = new Map<string, number>();
  for (const r of data ?? [])
    if (r.film_title) counts.set(r.film_title, (counts.get(r.film_title) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name]) => name);
}

export async function watchedHistory(id: string, watchlist = false) {
  const records: VaultEntry[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase
      .from("user_films")
      .select("*,film:films!inner(*)")
      .eq("film.source", "tmdb")
      .eq(watchlist ? "on_watchlist" : "watched", true)
      .eq("user_id", id)
      .order("film_id")
      .range(start, start + 499);
    if (error) throw new Error("Could not load these films.");
    for (const entry of data) {
      const addedAt =
        (entry as typeof entry & { watchlist_added_at?: string | null }).watchlist_added_at ??
        entry.created_at;
      if (entry.film)
        records.push({
          film: rowToFilm(entry.film),
          watchedOn: watchlist
            ? dateKey(new Date(addedAt))
            : (entry.watched_on ?? entry.created_at.slice(0, 10)),
          rating: entry.rating,
          ...(watchlist ? { addedAt } : {}),
          hasNote: false,
        });
    }
    if (data.length < 500) return records;
  }
}
export async function sharedCatalogue() {
  const { data, error } = await supabase
    .from("films")
    .select("*")
    .eq("source", "tmdb")
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw new Error("Could not load these films.");
  return data.map(rowToFilm);
}
export async function personalReplies(me: string, page: number) {
  const { data, error } = await supabase
    .from("review_comments")
    .select("id,body,review_id")
    .eq("user_id", me)
    .order("created_at", { ascending: false })
    .order("id")
    .range(page * 30, page * 30 + 30);
  if (error) throw new Error("Could not load comments.");
  return data.map((r) => ({ id: r.id, review: r.review_id, text: parseReply(r.body).text }));
}

export async function profileConnections(
  ownerId: string,
  kind: "followers" | "following",
  page: number,
  search: string,
) {
  type Person = Pick<Profile, "user_id" | "display_name" | "username" | "avatar_url">;
  const db = supabase as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data, error } = await db.rpc("profile_connections", {
    owner_id: ownerId,
    incoming: kind === "followers",
    page_number: page,
    search_term: search.trim().replace(/^@/, "").slice(0, 60),
  });
  fail(error, "Could not load who you follow.");
  return Array.isArray(data) ? (data as Person[]) : [];
}

export async function connections(
  me: string,
  kind: "followers" | "following",
  page: number,
  search: string,
) {
  const incoming = kind === "followers";
  const query = supabase
    .from("follows")
    .select(
      incoming
        ? "person:profiles!follows_follower_id_fkey!inner(*)"
        : "person:profiles!follows_following_id_fkey!inner(*)",
    )
    .eq(incoming ? "following_id" : "follower_id", me)
    .eq("status", "accepted")
    .order("created_at", { ascending: false })
    .order(incoming ? "follower_id" : "following_id");
  const term = search
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replaceAll("_", "\\_");
  if (term)
    query.or(`display_name.ilike.*${term}*,username.ilike.*${term}*`, {
      referencedTable: "person",
    });
  const { data, error } = await query.range(page * 30, page * 30 + 30);
  fail(error, "Could not load who you follow.");
  return (data ?? []).map((row) => row.person);
}

export async function weeklyFilms() {
  const now = Date.now(),
    first = new Date(now - 14 * 86400000).toISOString();
  const entries: { film_id: string; created_at: string; films: { title: string } }[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await supabase
      .from("reviews")
      .select("film_id,created_at,films!inner(title)")
      .gte("created_at", first)
      .order("id")
      .range(start, start + 499);
    if (error) throw new Error("Could not load reviews.");
    entries.push(...data);
    if (data.length < 500) break;
  }
  return weeklyGrowth(entries, now);
}

export async function mutedNames(ids: string[]) {
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id,username")
    .in("user_id", ids);
  if (error) throw new Error("Could not load profiles.");
  return Object.fromEntries(data.map((p) => [p.user_id, p.username]));
}

// A followed account may receive a post directly only if it follows the sender back.
export async function followingRecipients(me: string, page: number, term: string) {
  const users = await connections(me, "following", page, term);
  if (!users.length) return [];
  const { data, error } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("following_id", me)
    .eq("status", "accepted")
    .in(
      "follower_id",
      users.map((p) => p.user_id),
    );
  fail(error, "Could not check recipients.");
  const mutual = new Set(data?.map((p) => p.follower_id));
  return users.map((p) => ({ ...p, mutual: mutual.has(p.user_id) }));
}
