import { toReviewItem } from "./types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { TextFilter, TextAction } from "./text-posts.functions";
import type { Post } from "./social";

type Context = { userId: string; supabase: SupabaseClient<Database> };
const bucket = "cinelog-text-v1";
const files = () => supabaseAdmin.storage.from(bucket);
const owner = (id: string) => id.split("_")[0]!;
const valid = /^[a-f0-9-]{36}_[a-f0-9-]{36}$/i;

// Storage is private. Only this server reads objects. Resolve visibility on every request.
async function available(create: boolean) {
  const storage = supabaseAdmin.storage;
  const result = await storage.getBucket(bucket);
  if (result.data?.public === false) return true;
  if (result.data) throw Error("Unsafe storage");
  if (!create) {
    if (/not found/i.test(result.error?.message ?? "")) return false;
    throw Error("Storage unavailable");
  }
  const { error } = await storage.createBucket(bucket, {
    public: false,
    fileSizeLimit: 16384,
    allowedMimeTypes: ["application/json"],
  });
  if (error && (await storage.getBucket(bucket)).data?.public !== false)
    throw Error("Storage unavailable");
  return true;
}

async function members({ supabase, userId }: Context, ids: string[], circle = false) {
  const unique = [...new Set(ids)];
  const members = new Map<string, Post["author"]>();
  if (!unique.length) return members;
  const [profiles, links] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id,username,display_name,avatar_url,is_private")
      .in("user_id", unique),
    supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", userId)
      .eq("status", "accepted")
      .in("following_id", unique),
  ]);
  if (profiles.error || links.error) throw Error("Member lookup failed");
  const following = new Set(links.data.map((l) => l.following_id));
  for (const p of profiles.data) {
    if (p.user_id !== userId && !following.has(p.user_id) && (circle || p.is_private)) continue;
    members.set(p.user_id, {
      id: p.user_id,
      name: p.display_name,
      username: p.username,
      photo: p.avatar_url,
    });
  }
  return members;
}
async function put(path: string, data: object, upsert = false) {
  const { error } = await files().upload(path, JSON.stringify(data), {
    contentType: "application/json",
    cacheControl: "0",
    upsert,
  });
  if (error) throw Error("Publish failed");
}
async function get(path: string) {
  const { data, error } = await files().download(path);
  if (error) throw Error("Post unavailable");
  return JSON.parse(await data.text()) as { body: string; spoiler: boolean; parent: string | null };
}
async function actions(post: string) {
  const { data, error } = await files().list("actions/" + post, {
    limit: 1000,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw Error("Could not load responses");
  return data;
}
export async function write(ctx: Context, action: TextAction) {
  const me = ctx.userId;
  if (action.action === "publish") {
    if (!(await members(ctx, [me])).has(me)) throw Error("Profile missing");
    await available(true);
    await put("posts/" + me + "_" + crypto.randomUUID(), {
      body: action.body,
      spoiler: action.spoiler,
    });
    return;
  }
  const id = action.post;
  if (action.action === "delete" && owner(id) !== me) throw Error("Not yours");
  if (!(await members(ctx, [owner(id)])).has(owner(id)) || !(await available(false)))
    throw Error("Unavailable");
  await get("posts/" + id);
  const folder = "actions/" + id + "/";
  if (action.action === "delete") {
    const list = await actions(id);
    const { error } = await files().remove(["posts/" + id, ...list.map((a) => folder + a.name)]);
    if (error) throw Error("Delete failed");
  } else if (action.action === "like") {
    const key = folder + "like_" + me;
    if (action.liked) await put(key, {}, true);
    else if ((await files().remove([key])).error) throw Error("Unlike failed");
  } else {
    const list = await actions(id);
    if (
      list.length >= 990 ||
      (action.parent &&
        !list.some((a) => a.name.endsWith("_" + action.parent) && !a.name.startsWith("like_")))
    )
      throw Error("Reply unavailable");
    await put(folder + me + "_" + crypto.randomUUID(), {
      body: action.body,
      parent: action.parent,
    });
  }
}

export async function read(
  ctx: Context,
  f: TextFilter,
  withReplies = true,
): Promise<{ items: Post[]; next: number | null }> {
  const items: Post[] = [];
  if (!(await available(false))) return { items, next: null };
  const { data, error } = await files().list("posts", {
    offset: f.offset,
    limit: 40,
    sortBy: { column: "created_at", order: "desc" },
    search: f.id ?? f.author ?? "",
  });
  if (error) throw Error("Posts unavailable");
  const rows = data.filter(
    (r) =>
      valid.test(r.name) && (!f.id || r.name === f.id) && (!f.author || owner(r.name) === f.author),
  );
  const authors = await members(
    ctx,
    rows.map((r) => owner(r.name)),
    f.stream === "circle",
  );
  const visible = rows.filter((r) => authors.has(owner(r.name))).slice(0, 8);
  const last = visible.at(-1);
  const consumed = last && visible.length === 8 ? data.indexOf(last) + 1 : data.length;
  const next = consumed < data.length || data.length === 40 ? f.offset + consumed : null;
  const records = await Promise.all(
    visible.map(async (r) => {
      const doc = await get("posts/" + r.name);
      if (f.term && !doc.body.toLocaleLowerCase().includes(f.term.toLocaleLowerCase())) return null;
      return { r, doc, list: await actions(r.name) };
    }),
  );
  for (const record of records) {
    if (!record) continue;
    const { r, doc, list } = record;
    const likes = list.filter((a) => a.name.startsWith("like_"));
    const comments = list.filter((a) => valid.test(a.name));
    const replies: Post["replies"] = [];
    if (f.id && withReplies) {
      const recent = comments.slice(-30);
      const people = await members(
        ctx,
        recent.map((c) => owner(c.name)),
      );
      const shown = recent.filter((c) => people.has(owner(c.name)));
      const texts = await Promise.all(shown.map((c) => get("actions/" + r.name + "/" + c.name)));
      shown.forEach((c, i) => {
        const text = texts[i]!;
        replies.push({
          id: c.name.split("_")[1]!,
          author: people.get(owner(c.name))!,
          body: text.body,
          parent: text.parent,
        });
      });
    }
    items.push({
      id: r.name,
      author: authors.get(owner(r.name))!,
      created: r.created_at!,
      body: doc.body,
      spoiler: doc.spoiler,
      photo: null,
      review: null,
      original: null,
      repost: false,
      likes: likes.length,
      liked: likes.some((a) => a.name === "like_" + ctx.userId),
      replies,
      replyCount: comments.length,
    });
  }
  return { items, next };
}

// Only the authenticated author's recent posts are inspected for incoming activity.
export async function textActivity(ctx: Context) {
  if (!(await available(false))) return [];
  const { data, error } = await files().list("posts", {
    search: ctx.userId,
    limit: 8,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw Error("Posts unavailable");
  const rows = await Promise.all(
    data
      .filter((r) => valid.test(r.name) && owner(r.name) === ctx.userId)
      .map(async (r) =>
        (await actions(r.name)).slice(-30).map((a) => ({
          post: r.name,
          created: a.created_at!,
          id: "text:" + r.name + ":" + a.name + ":" + a.created_at,
          kind: a.name.startsWith("like_") ? ("like" as const) : ("comment" as const),
          user: a.name.startsWith("like_") ? a.name.slice(5) : owner(a.name),
        })),
      ),
  );
  const recent = rows
    .flat()
    .filter((n) => n.user !== ctx.userId)
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .slice(0, 35);
  const people = await members(
    ctx,
    recent.map((n) => n.user),
  );
  return recent.flatMap(({ user, ...event }) => {
    const actor = people.get(user);
    return actor ? [{ ...event, actor: { ...actor, photo: null }, review: null }] : [];
  });
}

// One reference per account and original. Never copy content into the share.
export async function toggleRepost(ctx: Context, target: string, active: boolean) {
  const path = "reposts/" + ctx.userId + "." + target;
  if (!active) {
    if ((await available(false)) && (await files().remove([path])).error)
      throw Error("Undo failed");
    return;
  }
  if (valid.test(target)) {
    if (!(await available(false)) || !(await members(ctx, [owner(target)])).has(owner(target)))
      throw Error("Unavailable");
    await get("posts/" + target);
  } else {
    const { data, error } = await ctx.supabase
      .from("review_feed")
      .select("id")
      .eq("id", target)
      .maybeSingle();
    if (error || !data) throw Error("Unavailable");
    await available(true);
  }
  await put(path, {}, true);
}

async function refs(offset: number, limit: number, author?: string) {
  const { data, error } = await files().list("reposts", {
    search: author ? author + "." : "",
    offset,
    limit,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw Error("Reposts unavailable");
  return data.map((r) => {
    const [actor, target] = r.name.split(".");
    return { actor: actor!, target: target!, created: r.created_at! };
  });
}
export async function ownReposts(ctx: Context) {
  const targets: string[] = [];
  if (!(await available(false))) return targets;
  for (let offset = 0; ; offset += 500) {
    const batch = await refs(offset, 500, ctx.userId);
    targets.push(...batch.filter((r) => r.actor === ctx.userId).map((r) => r.target));
    if (batch.length < 500) return targets;
  }
}

export async function reposts(ctx: Context, f: TextFilter) {
  if (!(await available(false))) return { items: [], next: null };
  const batch = await refs(f.offset, 32, f.author);
  const actors = await members(
    ctx,
    batch.map((r) => r.actor),
    f.stream === "circle",
  );
  const visible = batch
    .filter((r) => actors.has(r.actor) && (!f.author || r.actor === f.author))
    .slice(0, 4);
  const last = visible.at(-1);
  const used = last && visible.length === 4 ? batch.indexOf(last) + 1 : batch.length;
  const next = used < batch.length || batch.length === 32 ? f.offset + used : null;
  // The view enforces the current viewer's permissions, even after privacy changes.
  const ids = visible.filter((r) => !valid.test(r.target)).map((r) => r.target);
  const reviews = ids.length
    ? await ctx.supabase.from("review_feed").select("*").in("id", ids)
    : { data: [], error: null };
  if (reviews.error) throw Error("Reviews unavailable");
  const rows = await Promise.all(
    visible.map(async (r) => {
      const review = reviews.data.find((row) => row.id === r.target);
      const post = valid.test(r.target)
        ? (await read(ctx, { offset: 0, id: r.target }, false)).items[0]
        : null;
      if (!post && !review) return null;
      return {
        actor: actors.get(r.actor)!,
        created: r.created,
        target: r.target,
        review: review ? toReviewItem(review) : null,
        post: post ?? null,
      };
    }),
  );
  return { items: rows.filter((r) => r !== null), next };
}
