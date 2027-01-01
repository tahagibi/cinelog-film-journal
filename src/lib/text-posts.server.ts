import { showcaseFilms } from "./showcase-films";
import { OFFICIAL } from "./official";
import { excluded } from "./blocks.server";
import { wake } from "./live.server";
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
  const [profiles, links, blocked] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id,username,display_name,avatar_url,is_private")
      .in("user_id", unique),
    unique.every((id) => id === userId)
      ? { data: [], error: null }
      : supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", userId)
          .eq("status", "accepted")
          .in("following_id", unique),
    unique.every((id) => id === userId) ? new Set<string>() : excluded(userId),
  ]);
  if (profiles.error || links.error) throw Error("Member lookup failed");
  const following = new Set(links.data.map((l) => l.following_id));
  for (const p of profiles.data) {
    if (blocked.has(p.user_id)) continue;
    if (
      p.user_id !== OFFICIAL &&
      p.user_id !== userId &&
      !following.has(p.user_id) &&
      (circle || p.is_private)
    )
      continue;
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
type Version = {
  changed: string;
  body: string;
  spoiler: boolean;
  rating?: number;
  poll?: string[];
  photos?: number;
  audience?: Post["audience"];
};
export async function versions(ctx: Context, id: string): Promise<Version[]> {
  if (valid.test(id)) {
    if (owner(id) !== ctx.userId || !(await available(false))) throw Error("Unavailable");
    return (await get("posts/" + id)).history ?? [];
  }
  const { data, error } = await (ctx.supabase as unknown as SupabaseClient)
    .from("review_versions")
    .select("changed,body,spoiler,rating")
    .eq("review", id)
    .order("changed", { ascending: false })
    .order("version_id", { ascending: false })
    .limit(5);
  if (error) throw Error("Unavailable");
  return data ?? [];
}
type Document = {
  history?: Version[];
  choice?: number;
  body: string;
  spoiler: boolean;
  parent: string | null;
  photoCount?: number;
  photoKeys?: string[];
  pollKey?: string;
  edited?: boolean;
  quote?: string;
  audience?: Post["audience"];
  poll?: string[];
};
const mediaBucket = "cinelog-post-media-v1";
async function media(create = false) {
  const storage = supabaseAdmin.storage;
  const check = await storage.getBucket(mediaBucket);
  if (check.data?.public !== false) {
    if (!create || check.data || !/not found/i.test(check.error?.message ?? ""))
      throw Error("Media unavailable");
    const result = await storage.createBucket(mediaBucket, {
      public: false,
      fileSizeLimit: 1600000,
      allowedMimeTypes: ["application/json"],
    });
    if (result.error && (await storage.getBucket(mediaBucket)).data?.public !== false)
      throw Error("Media unavailable");
  }
  return storage.from(mediaBucket);
}
const paths = (id: string, count: number) => Array.from({ length: count }, (_, i) => id + "/" + i);
const photoKeys = (id: string, doc: Document) => doc.photoKeys ?? paths(id, doc.photoCount ?? 0);
const ballot = (doc: Document) => (doc.pollKey ? "vote_" + doc.pollKey + "_" : "ballot_");
export async function images(ctx: Context, id: string) {
  if (!(await available(false)) || !(await members(ctx, [owner(id)])).has(owner(id)))
    throw Error("Unavailable");
  const doc = await get("posts/" + id);
  if (!doc.photoCount) return [];
  const store = await media();
  return Promise.all(
    photoKeys(id, doc).map(async (key) => {
      const { data, error } = await store.download(key);
      if (error) throw Error("Photo unavailable");
      return JSON.parse(await data.text()) as string;
    }),
  );
}
async function replyAllowed(ctx: Context, author: string, doc: Document) {
  if (author === ctx.userId) return true;
  if (doc.audience === "closed") return false;
  if (doc.audience !== "following") return true;
  const { data, error } = await ctx.supabase
    .from("follows")
    .select("status")
    .eq("follower_id", author)
    .eq("following_id", ctx.userId)
    .eq("status", "accepted")
    .maybeSingle();
  return !error && !!data;
}
async function get(path: string) {
  const { data, error } = await files().download(path);
  if (error) throw Error("Post unavailable");
  return JSON.parse(await data.text()) as Document;
}
async function actions(post: string) {
  const result: { name: string; created_at: string | null }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await files().list("actions/" + post, {
      offset,
      limit: 500,
      sortBy: { column: "created_at", order: "asc" },
    });
    if (error) throw Error("Could not load responses");
    result.push(...data);
    if (data.length < 500) return result;
  }
}
export async function write(ctx: Context, action: TextAction) {
  const me = ctx.userId;
  if (action.action === "publish") {
    const [people] = await Promise.all([members(ctx, [me]), available(true)]);
    const author = people.get(me);
    if (!author) throw Error("Profile missing");
    const photos = action.photos ?? [];
    if (!action.body && !photos.length) throw Error("Empty post");
    let recipient: string | null = null;
    if (action.quote) {
      if (valid.test(action.quote)) {
        if (!(await members(ctx, [owner(action.quote)])).has(owner(action.quote)))
          throw Error("Unavailable");
        await get("posts/" + action.quote);
        recipient = owner(action.quote);
      } else {
        const { data, error } = await ctx.supabase
          .from("review_feed")
          .select("id,user_id")
          .eq("id", action.quote)
          .maybeSingle();
        if (!data || error) throw Error("Unavailable");
        recipient = data.user_id;
        if (recipient && (await excluded(me)).has(recipient)) throw Error("Unavailable");
      }
    }
    const id = me + "_" + crypto.randomUUID();
    const store = photos.length ? await media(true) : null;
    const uploaded: string[] = [];
    try {
      if (store) {
        const uploads = await Promise.allSettled(
          photos.map(async (value, i) => {
            const path = id + "/" + i;
            const { error } = await store.upload(path, JSON.stringify(value), {
              contentType: "application/json",
              cacheControl: "0",
            });
            if (error) throw Error("Upload failed");
            uploaded.push(path);
          }),
        );
        if (uploads.some((r) => r.status === "rejected")) throw Error("Upload failed");
      }
      await put("posts/" + id, {
        body: action.body,
        spoiler: action.spoiler,
        photoCount: photos.length,
        quote: action.quote,
        audience: action.audience,
        poll: action.poll,
      });
    } catch (e) {
      if (store && uploaded.length) await store.remove(uploaded);
      throw e;
    }
    if (recipient) await alertMember(ctx, recipient, "quote", id);
    await mention(ctx, action.body, id, recipient);
    return {
      id,
      author,
      created: new Date().toISOString(),
      body: action.body,
      spoiler: action.spoiler,
      photo: null,
      review: null,
      original: null,
      repost: false,
      likes: 0,
      liked: false,
      replies: [],
      replyCount: 0,
      photoCount: photos.length,
      canReply: true,
      audience: action.audience ?? "everyone",
      ...(action.quote ? { quote: action.quote } : {}),
      ...(action.poll
        ? { poll: { options: action.poll, counts: action.poll.map(() => 0), choice: -1 } }
        : {}),
    } satisfies Post;
  }
  const id = action.post;
  if ((action.action === "edit" || action.action === "delete") && owner(id) !== me)
    throw Error("Not yours");
  if (!(await members(ctx, [owner(id)])).has(owner(id)) || !(await available(false)))
    throw Error("Unavailable");
  const doc = await get("posts/" + id);
  const folder = "actions/" + id + "/";
  if (action.action === "edit") {
    const old = photoKeys(id, doc);
    const photos = action.photos ?? old.map((_, i) => i);
    if (!action.body && !photos.length) throw Error("Empty post");
    const poll = action.poll === undefined ? doc.poll : (action.poll ?? undefined);
    const changed = JSON.stringify(poll) !== JSON.stringify(doc.poll);
    if (poll && new Set(poll).size !== poll.length) throw Error("Duplicate options");
    if (changed && doc.poll && (await actions(id)).some((a) => a.name.startsWith(ballot(doc))))
      throw Error("Poll already has votes");
    const keys = photos.map((value) => {
      if (typeof value === "string") return id + "/" + crypto.randomUUID();
      if (!old[value]) throw Error("Unknown photo");
      return old[value];
    });
    if (new Set(keys).size !== keys.length) throw Error("Duplicate photo");
    const removed = old.filter((k) => !keys.includes(k));
    const store = action.photos && (keys.length || old.length) ? await media(true) : null;
    const uploaded: string[] = [];
    try {
      for (const [i, value] of photos.entries()) {
        if (typeof value !== "string" || !store) continue;
        const key = keys[i]!;
        const { error } = await store.upload(key, JSON.stringify(value), {
          contentType: "application/json",
          cacheControl: "0",
        });
        if (error) throw Error("Upload failed");
        uploaded.push(key);
      }
      const history: Version[] = [
        {
          changed: new Date().toISOString(),
          body: doc.body,
          spoiler: doc.spoiler,
          photos: old.length,
          audience: doc.audience ?? "everyone",
          ...(doc.poll ? { poll: doc.poll } : {}),
        },
        ...(doc.history ?? []),
      ].slice(0, 5);
      const next = {
        ...doc,
        history,
        body: action.body,
        spoiler: action.spoiler,
        audience: action.audience ?? doc.audience,
        edited: true,
        photoCount: keys.length,
        photoKeys: keys,
        poll,
        pollKey: changed ? crypto.randomUUID() : doc.pollKey,
      };
      // Respect the private post bucket limit even for heavily escaped Unicode text.
      while (history.length && new TextEncoder().encode(JSON.stringify(next)).length > 16384)
        history.pop();
      await put("posts/" + id, next, true);
    } catch (error) {
      if (store && uploaded.length) await store.remove(uploaded);
      throw error;
    }
    if (store && removed.length) await store.remove(removed);
  } else if (action.action === "vote") {
    if (
      !doc.poll?.[action.choice] ||
      (action.options && JSON.stringify(action.options) !== JSON.stringify(doc.poll))
    )
      throw Error("Invalid option");
    const list = await actions(id);
    const prefix = ballot(doc) + me;
    if (list.some((a) => a.name.startsWith(prefix))) throw Error("Already voted");
    await put(folder + prefix, { choice: action.choice });
  } else if ("comment" in action) {
    const list = await actions(id);
    const target = list.find((a) => valid.test(a.name) && a.name.endsWith("_" + action.comment));
    if (!target || !(await members(ctx, [owner(target.name)])).has(owner(target.name)))
      throw Error("Unavailable");
    if (action.action === "likeReply") {
      const path = folder + "heart_" + action.comment + "_" + me;
      if (action.liked) await put(path, {}, true);
      else if ((await files().remove([path])).error) throw Error("Failed");
    } else {
      if (owner(target.name) !== me) throw Error("Not yours");
      const path = folder + target.name;
      if (action.action === "deleteReply") {
        if (
          (
            await files().remove([
              path,
              ...list
                .filter((a) => a.name.startsWith("heart_" + action.comment + "_"))
                .map((a) => folder + a.name),
            ])
          ).error
        )
          throw Error("Delete failed");
      } else
        await put(
          path,
          { ...(await get(path)), body: action.body, spoiler: action.spoiler, edited: true },
          true,
        );
    }
  } else if (action.action === "delete") {
    const list = await actions(id);
    const pathsToDelete = ["posts/" + id, ...list.map((a) => folder + a.name)];
    for (let i = 0; i < pathsToDelete.length; i += 500) {
      const { error } = await files().remove(pathsToDelete.slice(i, i + 500));
      if (error) throw Error("Delete failed");
    }
    if (doc.photoCount) await (await media()).remove(photoKeys(id, doc));
  } else if (action.action === "like") {
    const key = folder + "like_" + me;
    if (action.liked) await put(key, {}, true);
    else if ((await files().remove([key])).error) throw Error("Unlike failed");
    if (owner(id) !== me) await wake([owner(id)], "activity");
  } else {
    if (!(await replyAllowed(ctx, owner(id), doc))) throw Error("Replies closed");
    const list = await actions(id);
    if (
      action.parent &&
      !list.some((a) => a.name.endsWith("_" + action.parent) && valid.test(a.name))
    )
      throw Error("Reply unavailable");
    const parent = list.find((a) => valid.test(a.name) && a.name.endsWith("_" + action.parent));
    const parentId = parent ? owner(parent.name) : null;
    if (parentId && !(await members(ctx, [parentId])).has(parentId)) throw Error("Unavailable");
    const commentId = crypto.randomUUID();
    await put(folder + me + "_" + commentId, {
      body: action.body,
      parent: action.parent,
      spoiler: action.spoiler,
    });
    if (parentId && parentId !== owner(id))
      await alertMember(ctx, parentId, "reply", id, commentId);
    if (owner(id) !== me) await wake([owner(id)], "activity");
    await mention(ctx, action.body, id, parentId, commentId);
  }
  return undefined;
}

export async function read(
  ctx: Context,
  f: TextFilter,
  withReplies = true,
): Promise<{ items: Post[]; next: number | null }> {
  const likedBy = f.likesOwner ?? ctx.userId;
  if (f.likesOwner && (f.personal !== "likes" || !(await likeAudience(ctx, likedBy))))
    throw Error("Private likes");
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
      if (f.media && !doc.photoCount) return null;
      if (f.term && !doc.body.toLocaleLowerCase().includes(f.term.toLocaleLowerCase())) return null;
      return { r, doc, list: await actions(r.name) };
    }),
  );
  for (const record of records) {
    if (!record) continue;
    const { r, doc, list } = record;
    const likes = list.filter((a) => a.name.startsWith("like_"));
    const comments = list.filter((a) => valid.test(a.name));
    if (f.personal === "likes" && !likes.some((a) => a.name === "like_" + likedBy)) continue;
    if (f.personal === "replies" && !comments.some((a) => owner(a.name) === ctx.userId)) continue;
    const replies: Post["replies"] = [];
    if (f.id && withReplies) {
      const end = Math.max(0, comments.length - (f.replyOffset ?? 0));
      const recent = comments.slice(Math.max(0, end - 25), end);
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
          created: c.created_at!,
          spoiler: !!text.spoiler,
          edited: !!text.edited,
          likes: list.filter((a) => a.name.startsWith("heart_" + c.name.split("_")[1] + "_"))
            .length,
          liked: list.some((a) => a.name === "heart_" + c.name.split("_")[1] + "_" + ctx.userId),
        });
      });
    }
    const votes = doc.poll
      ? await Promise.all(
          list
            .filter((a) => a.name.startsWith(ballot(doc)))
            .map(async (a) => ({
              mine: a.name === ballot(doc) + ctx.userId,
              choice: (await get("actions/" + r.name + "/" + a.name)).choice,
            })),
        )
      : [];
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
      moreReplies: comments.length > (f.replyOffset ?? 0) + 25,
      photoCount: doc.photoCount ?? 0,
      edited: !!doc.edited,
      canReply: await replyAllowed(ctx, owner(r.name), doc),
      audience: doc.audience ?? "everyone",
      ...(doc.quote ? { quote: doc.quote } : {}),
      ...(doc.poll
        ? {
            poll: {
              options: doc.poll,
              counts: doc.poll.map((_, i) => votes.filter((v) => v.choice === i).length),
              choice: votes.find((v) => v.mine)?.choice ?? -1,
            },
          }
        : {}),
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
        (await actions(r.name))
          .filter((a) => valid.test(a.name) || a.name.startsWith("like_"))
          .slice(-30)
          .map((a) => ({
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
  const [people, likers] = await Promise.all([
    members(
      ctx,
      recent.filter((n) => n.kind !== "like").map((n) => n.user),
    ),
    reactionProfiles(
      ctx,
      recent.filter((n) => n.kind === "like").map((n) => n.user),
      false,
    ),
  ]);
  return recent.flatMap(({ user, ...event }) => {
    const actor = (event.kind === "like" ? likers : people).get(user);
    return actor ? [{ ...event, actor: { ...actor, photo: null }, review: null }] : [];
  });
}

// Alert keys contain references only. Recheck both actor and source visibility when reading.
type Signal = "quote" | "repost" | "reply" | "mention";
async function alertMember(
  ctx: Context,
  recipient: string,
  kind: Signal,
  target: string,
  detail = "item",
) {
  if (recipient === ctx.userId) return;
  // A failed secondary write must never cause a duplicate publication on retry.
  try {
    if ((await excluded(ctx.userId)).has(recipient)) return;
    await put("alerts/" + recipient + "/" + [kind, ctx.userId, target, detail].join("."), {}, true);
    await wake([recipient], "activity");
  } catch {
    console.warn("CineLog notification could not be recorded");
  }
}
async function mention(
  ctx: Context,
  body: string,
  id: string,
  skip: string | null,
  detail?: string,
) {
  const handles = [
    ...new Set(
      Array.from(body.matchAll(/(?:^|\s)@([a-zA-Z0-9_]{3,24})\b/g), (m) => m[1]!.toLowerCase()),
    ),
  ].slice(0, 5);
  if (!handles.length) return;
  try {
    const { data, error } = await ctx.supabase
      .from("profiles")
      .select("user_id")
      .in("username", handles);
    if (error) throw error;
    await Promise.all(
      data
        .filter((p) => p.user_id !== skip && p.user_id !== owner(id))
        .map((p) => alertMember(ctx, p.user_id, "mention", id, detail)),
    );
  } catch {
    console.warn("CineLog mentions could not be recorded");
  }
}
export async function signals(ctx: Context) {
  if (!(await available(false))) return [];
  const { data, error } = await files().list("alerts/" + ctx.userId, {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw Error("Alerts unavailable");
  const rows = data.map((a) => {
    const [kind, actor, target] = a.name.split(".");
    return {
      kind: kind as Signal,
      actor: actor!,
      target: target!,
      created: a.created_at!,
      id: "alert:" + a.name,
    };
  });
  if (!rows.length) return [];
  const people = await members(
    ctx,
    rows.flatMap((r) => (valid.test(r.target) ? [r.actor, owner(r.target)] : [r.actor])),
  );
  const reviewIds = rows.filter((r) => !valid.test(r.target)).map((r) => r.target);
  const allowed = reviewIds.length
    ? await ctx.supabase.from("review_feed").select("id").in("id", reviewIds)
    : { data: [] };
  return rows.flatMap((r) => {
    const actor = people.get(r.actor),
      plain = valid.test(r.target);
    if (
      !actor ||
      (plain ? !people.has(owner(r.target)) : !allowed.data?.some((v) => v.id === r.target))
    )
      return [];
    return [
      {
        id: r.id,
        kind: r.kind,
        created: r.created,
        actor: { ...actor, photo: null },
        review: plain ? null : r.target,
        post: plain ? r.target : null,
      },
    ];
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
  let recipient: string | null = null;
  if (valid.test(target)) {
    if (!(await available(false)) || !(await members(ctx, [owner(target)])).has(owner(target)))
      throw Error("Unavailable");
    await get("posts/" + target);
    recipient = owner(target);
  } else {
    const { data, error } = await ctx.supabase
      .from("review_feed")
      .select("id,user_id")
      .eq("id", target)
      .maybeSingle();
    if (error || !data) throw Error("Unavailable");
    recipient = data.user_id;
    if (recipient && (await excluded(ctx.userId)).has(recipient)) throw Error("Unavailable");
    await available(true);
  }
  await put(path, {}, true);
  if (recipient) await alertMember(ctx, recipient, "repost", target);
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
  const blocked = await excluded(ctx.userId);
  const rows = await Promise.all(
    visible.map(async (r) => {
      const review = reviews.data.find((row) => row.id === r.target);
      const post = valid.test(r.target)
        ? (await read(ctx, { offset: 0, id: r.target }, false)).items[0]
        : null;
      if ((!post && !review) || (review?.user_id && blocked.has(review.user_id))) return null;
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

// Shard by event ID so two devices can mark unrelated notifications without replacing one another.
type Receipt = { read: string[]; removed: string[] };
export async function receipts(ctx: Context, change?: Receipt): Promise<Receipt> {
  const out: Receipt = { read: [], removed: [] };
  if (!(await available(!!change))) return out;
  const folder = "receipts/" + ctx.userId;
  if (change) {
    for (const kind of ["read", "removed"] as const) {
      await Promise.all(
        change[kind].map(async (id) => {
          if (!/^[a-zA-Z0-9:._+-]+$/.test(id)) throw Error("Invalid event");
          const token = btoa(id).replaceAll("/", "_").replaceAll("+", "-").replaceAll("=", "");
          await put(folder + "/" + kind + "." + token, {}, true);
        }),
      );
    }
    return change;
  }
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await files().list(folder, { limit: 500, offset });
    if (error) throw Error("Receipts unavailable");
    for (const f of data) {
      const [kind, token] = f.name.split(".");
      if ((kind === "read" || kind === "removed") && token)
        out[kind].push(atob(token.replaceAll("_", "/").replaceAll("-", "+")));
    }
    if (data.length < 500) return out;
  }
}

type Showcase = import("./text-posts.functions").Showcase;
async function showcaseDoc(id: string, create = false) {
  const { snapshot, ready } = await import("./chat-storage.server");
  return (await ready(create)) ? snapshot<{ profile: Showcase | null }>("showcases/" + id) : null;
}
export async function publishShowcase(ctx: Context, data: Showcase | null, automatic = false) {
  const doc = await showcaseDoc(ctx.userId, true);
  if (!doc) throw Error("Unavailable");
  if (automatic && (!data?.autoKey || doc.value?.profile?.autoKey !== data.autoKey)) return false;
  const id = ctx.userId;
  if (!data) {
    await doc.commit({ profile: null });
    await removeLegacyShowcase(id);
    return;
  }
  await verifyPins(ctx, data.pins);
  await doc.commit({ profile: data });
  if (!automatic && !doc.value) await removeLegacyShowcase(id);
  return true;
}
async function verifyPins(ctx: Context, pins: string[]) {
  const id = ctx.userId;
  if (!(await members(ctx, [id])).has(id)) throw Error("Unknown profile");
  for (const pin of pins) {
    if (pin.startsWith("post:")) {
      if (owner(pin.slice(5)) !== id || !(await available(false))) throw Error("Not yours");
      await get("posts/" + pin.slice(5));
    } else {
      const result = await ctx.supabase
        .from("review_feed")
        .select("user_id")
        .eq("id", pin)
        .maybeSingle();
      if (result.error || result.data?.user_id !== id) throw Error("Not yours");
    }
  }
}
// Merge only edited fields, so a device without a local library cannot erase another device's data.
export async function updateSharedProfile(
  ctx: Context,
  patch: import("./text-posts.functions").ProfileChanges,
) {
  const id = ctx.userId;
  const doc = await showcaseDoc(id, true);
  if (!doc) throw Error("Unavailable");
  const previous = doc.value ? doc.value.profile : await legacyShowcase(id);
  if (patch.initial && doc.value && !previous) return;
  const base = previous ?? { cover: "", favorites: [], pins: [], lists: [] };
  const pins = patch.initial && base.pins.length ? undefined : patch.pins;
  await verifyPins(ctx, pins ?? []);
  const lists = new Map(base.lists.map((l) => [l.name, l]));
  if (!patch.initial) for (const name of patch.remove ?? []) lists.delete(name);
  for (const list of patch.lists ?? [])
    if (!patch.initial || !lists.has(list.name)) lists.set(list.name, list);
  if (lists.size > 10) throw Error("Too many shared lists");
  const profile = {
    cover: patch.initial && base.cover ? base.cover : (patch.cover ?? base.cover),
    favorites:
      patch.initial && base.favorites.length ? base.favorites : (patch.favorites ?? base.favorites),
    pins: pins ?? base.pins,
    lists: Array.from(lists.values()),
  };
  await doc.commit({ profile });
  if (previous && !doc.value) await removeLegacyShowcase(id);
}
async function removeLegacyShowcase(id: string) {
  const check = await supabaseAdmin.storage.getBucket(mediaBucket);
  if (check.data?.public === false)
    if ((await supabaseAdmin.storage.from(mediaBucket).remove(["profile/" + id])).error)
      throw Error("Cannot remove profile");
}
async function legacyShowcase(id: string) {
  const check = await supabaseAdmin.storage.getBucket(mediaBucket);
  if (!check.data && /not found/i.test(check.error?.message ?? "")) return null;
  if (check.data?.public !== false) throw Error("Media unavailable");
  const store = supabaseAdmin.storage.from(mediaBucket);
  const listed = await store.list("profile", { search: id, limit: 1 });
  if (listed.error) throw Error("Profile unavailable");
  if (!listed.data.some((f) => f.name === id)) return null;
  const result = await store.download("profile/" + id);
  if (result.error) throw Error("Profile unavailable");
  return JSON.parse(await result.data.text()) as Showcase;
}
export async function readShowcaseHeader(ctx: Context, id: string) {
  const { ready, snapshot } = await import("./chat-storage.server");
  const [people, available] = await Promise.all([members(ctx, [id]), ready(false)]);
  if (!people.has(id)) return null;
  const doc = available ? await snapshot<{ profile: Showcase | null }>("showcases/" + id) : null;
  const profile = doc?.value ? doc.value.profile : await legacyShowcase(id);
  if (!profile) return null;
  const { cover, pins, favorites, lists } = profile;
  return { cover, pins, favorites, lists };
}
export async function readShowcase(ctx: Context, id: string) {
  const profile = await readShowcaseHeader(ctx, id);
  if (!profile) return null;
  return {
    cover: profile.cover,
    pins: profile.pins,
    ...(await showcaseFilms(ctx.supabase, profile)),
  };
}

export async function privateBackup(ctx: Context, content?: string | null) {
  const key = "private-backups/" + ctx.userId;
  const { restore } = await import("./backup");
  if (typeof content === "string") {
    const parsed = restore(JSON.parse(content), ctx.userId);
    const json = JSON.stringify({ version: 1, userId: ctx.userId, ...parsed });
    if (new TextEncoder().encode(json).length > 1500000) throw Error("Backup too large");
    const store = await media(true);
    const { error } = await store.upload(key, json, {
      contentType: "application/json",
      upsert: true,
      cacheControl: "0",
    });
    if (error) throw Error("Cannot store backup");
    return null;
  }
  const store = await media();
  if (content === null) {
    if ((await store.remove([key])).error) throw Error("Cannot remove backup");
    return null;
  }
  const { error, data } = await store.download(key);
  if (error || !data) throw Error("Backup unavailable");
  return restore(JSON.parse(await data.text()), ctx.userId);
}
export async function reportablePost(ctx: Context, id: string, reply?: string) {
  if (!valid.test(id) || !(await read(ctx, { id, offset: 0 }, false)).items.length)
    throw Error("Unavailable");
  if (!reply) return owner(id);
  const row = (await actions(id)).find((a) => valid.test(a.name) && a.name.split("_")[1] === reply);
  if (!row || !(await members(ctx, [owner(row.name)])).has(owner(row.name)))
    throw Error("Unavailable");
  return owner(row.name);
}
export async function removeAccountCopies(me: string) {
  const doc = await showcaseDoc(me);
  if (doc?.value) await doc.commit({ profile: null });
  const check = await supabaseAdmin.storage.getBucket(mediaBucket);
  if (!check.data && /not found/i.test(check.error?.message ?? "")) return;
  if (check.data?.public !== false) throw Error("Private storage unavailable");
  const { error } = await supabaseAdmin.storage
    .from(mediaBucket)
    .remove(["profile/" + me, "private-backups/" + me]);
  if (error) throw Error("Cleanup failed");
}

type LikesMode = import("./text-posts.functions").LikesMode;
export async function likeAudience(ctx: Context, id: string, mode?: LikesMode) {
  const mine = id === ctx.userId;
  if (mode && !mine) throw Error("Forbidden");
  if (mode) {
    const { error } = await ctx.supabase
      .from("like_settings")
      .upsert({ user_id: id, visibility: mode }, { onConflict: "user_id" });
    if (error) throw Error("Likes visibility could not be saved");
    return mode;
  }
  // Another member's row is returned only when the database permits this visitor to see their likes.
  const { data, error } = await ctx.supabase
    .from("like_settings")
    .select("visibility")
    .eq("user_id", id)
    .maybeSingle();
  if (error) throw Error("Likes visibility unavailable");
  const saved = (data?.visibility ?? "private") as LikesMode;
  if (mine) return saved;
  if (saved === "private" || !(await members(ctx, [id], saved === "followers")).has(id))
    return null;
  return saved;
}
export async function sharedReviews(ctx: Context, id: string, page: number) {
  if (!(await likeAudience(ctx, id))) throw Error("Private likes");
  // Everything is read as the visitor, so the database enforces liker and content privacy.
  const likes = await ctx.supabase
    .from("review_likes")
    .select("review_id")
    .eq("user_id", id)
    .order("created_at", { ascending: false })
    .order("review_id")
    .range(page * 30, page * 30 + 30);
  if (likes.error) throw Error("Likes unavailable");
  const ids = likes.data.slice(0, 30).map((r) => r.review_id);
  if (!ids.length) return { items: [], more: false };
  const rows = await ctx.supabase.from("review_feed").select("*").in("id", ids);
  if (rows.error) throw Error("Reviews unavailable");
  const visible = await members(
    ctx,
    rows.data.flatMap((r) => (r.user_id ? [r.user_id] : [])),
  );
  return {
    items: rows.data
      .filter((r) => r.user_id && visible.has(r.user_id))
      .map(toReviewItem)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    more: likes.data.length > 30,
  };
}

export async function textExists(id: string) {
  if (!valid.test(id) || !(await available(false))) return false;
  const result = await files().list("posts", { search: id, limit: 1 });
  if (result.error) throw Error("Unavailable");
  return result.data.some((r) => r.name === id);
}
export async function sharedText(id: string) {
  const doc = await get("posts/" + id);
  return {
    body: doc.spoiler ? "" : doc.body.slice(0, 220),
    spoiler: doc.spoiler,
    photo: !!doc.photoCount,
  };
}

// A reaction on a visible post exposes only a public profile card. The separate
// likeAudience check is still required for browsing a person's entire history.
async function reactionProfiles(ctx: Context, ids: string[], photos = true) {
  const result = new Map<string, Post["author"]>();
  if (!ids.length) return result;
  const blocked = await excluded(ctx.userId);
  const visible = [...new Set(ids)].filter((id) => !blocked.has(id));
  if (!visible.length) return result;
  const profiles = ctx.supabase.from("profiles");
  const { data, error } = photos
    ? await profiles.select("user_id,username,display_name,avatar_url").in("user_id", visible)
    : await profiles.select("user_id,username,display_name").in("user_id", visible);
  if (error) throw Error("Members unavailable");
  for (const p of data)
    if (visible.includes(p.user_id))
      result.set(p.user_id, {
        id: p.user_id,
        name: p.display_name,
        username: p.username,
        photo: "avatar_url" in p && typeof p.avatar_url === "string" ? p.avatar_url : null,
      });
  return result;
}

export async function postLikers(ctx: Context, target: string, offset: number) {
  const size = 24;
  let ids: string[];
  if (valid.test(target)) {
    if (!(await available(false)) || !(await members(ctx, [owner(target)])).has(owner(target)))
      throw Error("Unavailable");
    await get("posts/" + target);
    const { data, error } = await files().list("actions/" + target, {
      search: "like_",
      offset,
      limit: size + 1,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (error) throw Error("Unavailable");
    ids = data.filter((r) => r.name.startsWith("like_")).map((r) => r.name.slice(5));
  } else {
    // Check the exact review with the viewer's RLS before reading its reactions.
    const review = await ctx.supabase.from("reviews").select("id").eq("id", target).maybeSingle();
    if (review.error || !review.data) throw Error("Unavailable");
    const likes = await supabaseAdmin
      .from("review_likes")
      .select("user_id")
      .eq("review_id", target)
      .order("created_at", { ascending: false })
      .order("user_id")
      .range(offset, offset + size);
    if (likes.error) throw Error("Unavailable");
    ids = likes.data.map((r) => r.user_id);
  }
  const page = ids.slice(0, size);
  const people = await reactionProfiles(ctx, page);
  return {
    items: page.flatMap((id) => people.get(id) ?? []),
    next: ids.length > size ? offset + size : null,
  };
}

// No target from the browser: only return events on the authenticated owner's reviews.
export async function incomingReviewLikes(ctx: Context) {
  const { data, error } = await supabaseAdmin
    .from("review_likes")
    .select("user_id,review_id,created_at,reviews!inner(user_id)")
    .eq("reviews.user_id", ctx.userId)
    .neq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw Error("Activity unavailable");
  const blocked = await excluded(ctx.userId);
  return data.flatMap((r) =>
    r.reviews.user_id === ctx.userId && r.user_id !== ctx.userId && !blocked.has(r.user_id)
      ? [{ user_id: r.user_id, review_id: r.review_id, created_at: r.created_at }]
      : [],
  );
}

export async function removeReportedPost(id: string, author: string, reply?: string) {
  if (!valid.test(id)) throw Error("Invalid post");
  const folder = "actions/" + id + "/";
  const list = await actions(id);
  if (reply) {
    const target = list.find((a) => valid.test(a.name) && a.name.split("_")[1] === reply);
    if (!target) return;
    if (owner(target.name) !== author) throw Error("Author mismatch");
    const keys = list
      .filter((a) => a.name === target.name || a.name.startsWith("heart_" + reply + "_"))
      .map((a) => folder + a.name);
    if ((await files().remove(keys)).error) throw Error("Delete failed");
    return;
  }
  if (owner(id) !== author) throw Error("Author mismatch");
  const keys = list.map((a) => folder + a.name);
  for (let i = 0; i < keys.length; i += 500)
    if ((await files().remove(keys.slice(i, i + 500))).error) throw Error("Delete failed");
  const bucketState = await supabaseAdmin.storage.getBucket(mediaBucket);
  if (bucketState.error && !/not found/i.test(bucketState.error.message))
    throw Error("Storage unavailable");
  if (bucketState.data?.public === false) {
    const bucket = supabaseAdmin.storage.from(mediaBucket);
    const entries = await bucket.list(id);
    if (entries.error) throw Error("Media unavailable");
    const result = entries.data.length
      ? await bucket.remove(entries.data.map((e) => id + "/" + e.name))
      : { error: null };
    if (result.error) throw Error("Media unavailable");
  }
  if ((await files().remove(["posts/" + id])).error) throw Error("Delete failed");
}

export async function publishOfficial(id: string, body: string, comments: boolean) {
  if (!id.startsWith(OFFICIAL + "_") || !valid.test(id)) throw Error("Invalid author");
  await available(true);
  await put("posts/" + id, {
    body,
    spoiler: false,
    photoCount: 0,
    audience: comments ? "everyone" : "closed",
  });
}

export async function notificationComments(
  ctx: Context,
  items: { post: string; action: string }[],
) {
  const visible = await members(
    ctx,
    items.flatMap((r) => [owner(r.post), owner(r.action)]),
  );
  const { commentText } = await import("./notification-details");
  const posts = new Map<string, Promise<Document>>();
  const output: Record<string, ReturnType<typeof commentText>> = {};
  for (let offset = 0; offset < items.length; offset += 5) {
    await Promise.all(
      items.slice(offset, offset + 5).map(async ({ post, action }) => {
        if (!visible.has(owner(post)) || !visible.has(owner(action))) return;
        try {
          if (!posts.has(post)) posts.set(post, get("posts/" + post));
          await posts.get(post);
          const doc = await get("actions/" + post + "/" + action);
          output[post + "/" + action] = commentText(doc.body, doc.spoiler);
        } catch {
          /* A removed post or comment must not be reconstructed from history. */
        }
      }),
    );
  }
  return output;
}

// Only published shelves of public accounts. Personal collections never leave the owner.
export async function publicShelves(ctx: Context, term: string, offset: number) {
  const { closeMatch } = await import("./journal");
  const size = 8;
  const { data, error } = await ctx.supabase
    .from("profiles")
    .select("user_id,username")
    .eq("is_private", false)
    .neq("user_id", ctx.userId)
    .order("user_id")
    .range(offset, offset + size);
  if (error) throw Error("Lists unavailable");
  const page = (data ?? []).slice(0, size);
  const visible = await members(
    ctx,
    page.map((p) => p.user_id),
  );
  const shelves = await Promise.all(
    page
      .filter((p) => visible.has(p.user_id))
      .map(async (p) => {
        const header = await readShowcaseHeader(ctx, p.user_id);
        if (!header?.lists.length) return [];
        const { lists } = await showcaseFilms(ctx.supabase, { favorites: [], lists: header.lists });
        return lists
          .filter(
            (l) =>
              l.films.length &&
              (!term ||
                closeMatch(l.name, term) ||
                closeMatch("@" + p.username, term) ||
                l.films.some((f) => closeMatch(f.title, term))),
          )
          .map((l) => ({ ...l, username: p.username }));
      }),
  );
  return { items: shelves.flat(), next: data && data.length > size ? offset + size : null };
}
