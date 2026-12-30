import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SharedPost } from "./social";
import { excluded } from "./blocks.server";
import { textExists, sharedText } from "./text-posts.server";
import type { thread } from "./chat.server";

type Context = Parameters<typeof thread>[0];
export type Reference = { target: string; author: string };

export async function reference(ctx: Context, target: string): Promise<Reference> {
  if (target.includes("_")) {
    const ref = { target, author: target.split("_")[0]! };
    if ((await resolveShares(ctx, [ref])).get(target)?.state !== "open") throw Error("Unavailable");
    return ref;
  }
  const { data, error } = await ctx.supabase
    .from("review_feed")
    .select("user_id")
    .eq("id", target)
    .maybeSingle();
  if (error || !data?.user_id || (await excluded(ctx.userId)).has(data.user_id))
    throw Error("Unavailable");
  const ref = { target, author: data.user_id };
  if ((await resolveShares(ctx, [ref])).get(target)?.state !== "open") throw Error("Unavailable");
  return ref;
}

// Resolve again on each thread refresh. Never store message snapshots of a post.
export async function resolveShares(ctx: Context, refs: Reference[]) {
  const result = new Map<string, SharedPost>();
  const unique = [...new Map(refs.map((r) => [r.target, r])).values()];
  if (!unique.length) return result;
  const blocked = await excluded(ctx.userId);
  for (let i = 0; i < unique.length; i += 30) {
    const batch = unique.slice(i, i + 30);
    const authors = [...new Set(batch.map((r) => r.author))];
    const reviews = batch.filter((r) => !r.target.includes("_")).map((r) => r.target);
    const [profiles, links, existing, rows] = await Promise.all([
      ctx.supabase
        .from("profiles")
        .select("user_id,username,display_name,avatar_url,is_private")
        .in("user_id", authors),
      ctx.supabase
        .from("follows")
        .select("following_id,status")
        .eq("follower_id", ctx.userId)
        .in("following_id", authors),
      reviews.length
        ? supabaseAdmin.from("reviews").select("id,user_id").in("id", reviews)
        : { data: [], error: null },
      reviews.length
        ? ctx.supabase
            .from("review_feed")
            .select("id,user_id,film_id,film_title,film_poster_url,body,contains_spoilers")
            .in("id", reviews)
        : { data: [], error: null },
    ]);
    if (profiles.error || links.error || existing.error || rows.error) throw Error("Unavailable");
    await Promise.all(
      batch.map(async ({ target, author }) => {
        const member = profiles.data.find((p) => p.user_id === author);
        if (blocked.has(author) || !member) {
          result.set(target, { state: "unavailable" });
          return;
        }
        const text = target.includes("_");
        if (
          !(text
            ? await textExists(target)
            : existing.data.some((r) => r.id === target && r.user_id === author))
        ) {
          result.set(target, { state: "deleted" });
          return;
        }
        const link = links.data.find((l) => l.following_id === author);
        if (author !== ctx.userId && member.is_private && link?.status !== "accepted") {
          result.set(target, {
            state: link?.status === "pending" ? "pending" : "private",
            username: member.username,
          });
          return;
        }
        const identity = {
          state: "open" as const,
          authorId: author,
          target,
          name: member.display_name,
          username: member.username,
          avatar: member.avatar_url,
        };
        if (text) {
          if (target.split("_")[0] !== author) throw Error("Invalid reference");
          result.set(target, {
            ...identity,
            ...(await sharedText(target)),
            title: null,
            poster: null,
          });
        } else {
          const row = rows.data.find((r) => r.id === target && r.user_id === author);
          result.set(
            target,
            row
              ? {
                  ...identity,
                  body: row.contains_spoilers ? "" : (row.body ?? "").slice(0, 220),
                  filmRef: row.film_id,
                  title: row.film_title,
                  poster: row.film_poster_url,
                  spoiler: !!row.contains_spoilers,
                  photo: false,
                }
              : { state: "unavailable" },
          );
        }
      }),
    );
  }
  return result;
}

// Only return a collective warning, never identify a blocked member or disclose a follow graph.
export async function mayMiss(author: string, recipients: string[]) {
  const ids = [...new Set(recipients)].filter((id) => id !== author);
  if (!ids.length) return false;
  const blocked = await excluded(author);
  if (ids.some((id) => blocked.has(id))) return true;
  const profile = await supabaseAdmin
    .from("profiles")
    .select("is_private")
    .eq("user_id", author)
    .maybeSingle();
  if (profile.error || !profile.data) throw Error("Unavailable");
  if (!profile.data.is_private) return false;
  const links = await supabaseAdmin
    .from("follows")
    .select("follower_id")
    .eq("following_id", author)
    .eq("status", "accepted")
    .in("follower_id", ids);
  if (links.error) throw Error("Unavailable");
  return ids.some((id) => !links.data.some((l) => l.follower_id === id));
}
