import type { SupabaseClient } from "@supabase/supabase-js";
import { getReviewLikeEvents } from "./text-posts.functions";
import { supabase } from "@/integrations/supabase/client";
import type { Notification } from "./social";
import { parseReply } from "./threads";

type EventRow = Omit<Notification, "read" | "actor"> & { user: string };
// Read only activity the signed-in member can see. No changes to database policies.
export async function activity(me: string, username: string, requested: Record<string, string>) {
  const [incoming, likes, ratings, comments, own, mentions, tags] = await Promise.all([
    supabase
      .from("follows")
      .select("follower_id,status,created_at")
      .eq("following_id", me)
      .order("created_at", { ascending: false })
      .limit(60),
    getReviewLikeEvents().then((data) => ({ data, error: null })),
    supabase
      .from("review_ratings")
      .select("user_id,review_id,created_at,reviews!inner(user_id)")
      .eq("reviews.user_id", me)
      .neq("user_id", me)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("review_comments")
      .select("id,user_id,body,review_id,created_at,reviews!inner(user_id)")
      .eq("reviews.user_id", me)
      .neq("user_id", me)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("review_comments")
      .select("id,review_id")
      .eq("user_id", me)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("reviews")
      .select("id,user_id,body,created_at")
      .neq("user_id", me)
      .ilike("body", "%@" + username.replaceAll("_", "\\_") + "%")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("review_comments")
      .select("id,user_id,body,review_id,created_at")
      .neq("user_id", me)
      .ilike("body", "%@" + username.replaceAll("_", "\\_") + "%")
      .order("created_at", { ascending: false })
      .limit(60),
  ]);
  for (const r of [incoming, likes, ratings, comments, own, mentions, tags])
    if (r.error) throw new Error("Activity unavailable");
  const rows = new Map<string, EventRow>();
  function add(
    kind: EventRow["kind"],
    user: string,
    created: string,
    review: string | null,
    key: string,
  ) {
    const id = kind + ":" + key + ":" + created;
    rows.set(id, { id, kind, user, created, review, post: null });
  }
  for (const f of incoming.data ?? [])
    add(
      f.status === "pending" ? "request" : "follow",
      f.follower_id,
      f.created_at,
      null,
      f.follower_id,
    );
  for (const r of likes.data ?? [])
    add("like", r.user_id, r.created_at, r.review_id, r.review_id + r.user_id);
  for (const r of ratings.data ?? [])
    add("helpful", r.user_id, r.created_at, r.review_id, r.review_id + r.user_id);
  for (const r of mentions.data ?? [])
    if (
      r.body
        .match(/(?<![\p{L}\p{N}_])@[a-z0-9_]+/giu)
        ?.some((tag) => tag.toLowerCase() === "@" + username.toLowerCase())
    )
      add("mention", r.user_id, r.created_at, r.id, r.id);
  for (const c of tags.data ?? [])
    if (
      c.body
        .match(/(?<![\p{L}\p{N}_])@[a-z0-9_]+/giu)
        ?.some((tag) => tag.toLowerCase() === "@" + username.toLowerCase()) &&
      !comments.data?.some((other) => other.id === c.id)
    )
      add("mention", c.user_id, c.created_at, c.review_id, c.id);
  const parents = new Map(own.data?.map((c) => [c.id, c.review_id]));
  const ids = [...new Set(parents.values())];
  const replies = ids.length
    ? await supabase
        .from("review_comments")
        .select("id,user_id,body,review_id,created_at")
        .in("review_id", ids)
        .neq("user_id", me)
        .like("body", "[↩](#comment-%")
        .order("created_at", { ascending: false })
        .limit(150)
    : { data: [], error: null };
  if (replies.error) throw new Error("Replies unavailable");
  const mine = new Set(comments.data?.map((c) => c.id));
  for (const c of [...(comments.data ?? []), ...(replies.data ?? [])]) {
    const parent = parseReply(c.body).parent;
    const reply = !!parent && parents.get(parent) === c.review_id;
    if (reply || mine.has(c.id))
      add(reply ? "reply" : "comment", c.user_id, c.created_at, c.review_id, c.id);
  }
  if (Object.keys(requested).length) {
    const accepted = await supabase
      .from("follows")
      .select("following_id,created_at")
      .eq("follower_id", me)
      .eq("status", "accepted")
      .order("created_at", { ascending: false })
      .limit(300);
    for (const f of accepted.data ?? [])
      if (requested[f.following_id] === f.created_at)
        add("accepted", f.following_id, f.created_at, null, f.following_id);
  }
  const alerts = await (supabase as unknown as SupabaseClient).rpc("cl_review_alerts");
  if (!alerts.error)
    for (const r of alerts.data ?? []) add("new_review", r.user_id, r.created_at, r.id, r.id);
  const recent = [...rows.values()].sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  if (!recent.length) return [];
  const people = await supabase
    .from("profiles")
    .select("user_id,username,display_name")
    .in("user_id", [...new Set(recent.map((r) => r.user))]);
  if (people.error) throw new Error("People unavailable");
  return recent.flatMap(({ user, ...row }) => {
    const person = people.data.find((p) => p.user_id === user);
    return person
      ? [
          {
            ...row,
            actor: { id: user, name: person.display_name, username: person.username, photo: null },
          },
        ]
      : [];
  });
}
