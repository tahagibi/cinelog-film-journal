import { expect, it, vi, beforeEach } from "vitest";
import { accessTable, resetAccess, tables } from "./access-fake";
import {
  read,
  write,
  textActivity,
  versions,
  reposts,
  ownReposts,
  toggleRepost,
} from "@/lib/text-posts.server";
const { objects, storage } = vi.hoisted(() => {
  const objects = new Map<string, string>();
  const storage = {
    getBucket: vi.fn(async () => ({ data: { public: false } })),
    from: () => ({
      upload: async (key: string, value: string) => {
        objects.set(key, value);
        return {};
      },
      download: async (key: string) => ({ data: { text: () => objects.get(key) } }),
      remove: async (keys: string[]) => {
        keys.forEach((k) => objects.delete(k));
        return {};
      },
      list: async (folder: string) => ({
        data: [...objects.keys()]
          .filter((k) => k.startsWith(folder + "/"))
          .sort()
          .reverse()
          .map((k) => ({ name: k.slice(folder.length + 1), created_at: "2026-12-27T10:00:00Z" })),
      }),
    }),
  };
  return { storage, objects };
});
vi.mock("@/integrations/supabase/client.server", async () => {
  const { accessTable } = await import("./access-fake");
  return { supabaseAdmin: { storage, from: accessTable } };
});
const author = "00000000-0000-4000-8000-000000000001",
  reader = "00000000-0000-4000-8000-000000000002";
function session(userId: string, accepted = false) {
  const rows = [author, reader].map((id) => ({
    user_id: id,
    is_private: id === author,
    username: id,
    display_name: id,
  }));
  return {
    userId,
    supabase: {
      from: (name: string) => {
        if (name in tables) return accessTable(name);
        const chain = {
          select: () => chain,
          eq: () => chain,
          in: () => ({
            data: name === "profiles" ? rows : accepted ? [{ following_id: author }] : [],
          }),
        };
        return chain;
      },
    },
  } as unknown as Parameters<typeof read>[0];
}
beforeEach(() => {
  objects.clear();
  resetAccess();
});
const publish = { action: "publish", body: "muazzam", spoiler: false } as const;
it("shows a film-free post only to its author and accepted followers of a private account", async () => {
  await write(session(author), publish);
  const result = await read(session(author), { offset: 0, stream: "circle" });
  expect(result.items[0]).toMatchObject({ body: "muazzam", review: null, author: { id: author } });
  const id = result.items[0]!.id;
  expect((await read(session(reader), { offset: 0, id })).items).toHaveLength(0);
  expect((await read(session(reader, true), { offset: 0, term: "muazzam" })).items).toHaveLength(1);
  await expect(write(session(reader, true), { action: "delete", post: id })).rejects.toThrow();
  await expect(write(session(reader), { action: "like", post: id, liked: true })).rejects.toThrow();
});
it("retains likes and replies, generates activity and removes the thread on delete", async () => {
  await write(session(author), publish);
  const post = (await read(session(author), { offset: 0 })).items[0]!.id;
  const viewer = session(reader, true);
  await write(viewer, { post, action: "like", liked: true });
  await write(viewer, { post, action: "reply", parent: null, body: "evet" });
  expect((await read(viewer, { offset: 0, id: post })).items[0]).toMatchObject({
    likes: 1,
    liked: true,
    replies: [{ body: "evet" }],
  });
  // The owner's notification does not depend on the actor's profile setting.
  expect((await textActivity(session(author))).find((n) => n.kind === "like")?.actor.id).toBe(
    reader,
  );
  const { likeAudience } = await import("@/lib/text-posts.server");
  await likeAudience(viewer, reader, "public");
  expect((await textActivity(session(author))).map((n) => n.kind).sort()).toEqual([
    "comment",
    "like",
  ]);
  await write(viewer, { post, action: "like", liked: false });
  expect((await textActivity(session(author))).map((n) => n.kind)).toEqual(["comment"]);
  await write(session(author), { post, action: "delete" });
  expect(objects.size).toBe(0);
});
it("refuses to write if the storage bucket is public", async () => {
  storage.getBucket.mockResolvedValueOnce({ data: { public: true } });
  await expect(write(session(author), publish)).rejects.toThrow("Unsafe storage");
  expect(objects.size).toBe(0);
});

it("reposts a text post once, enforces the original privacy, and supports undo", async () => {
  await write(session(author), publish);
  const target = (await read(session(author), { offset: 0 })).items[0]!.id;
  const follower = session(reader, true);
  await expect(toggleRepost(session(reader), target, true)).rejects.toThrow();
  await toggleRepost(follower, target, true);
  await toggleRepost(follower, target, true);
  expect(await ownReposts(follower)).toEqual([target]);
  expect((await reposts(follower, { offset: 0, stream: "circle" })).items[0]).toMatchObject({
    actor: { id: reader },
    post: { body: "muazzam", author: { id: author } },
  });
  expect((await reposts(session(reader), { offset: 0 })).items).toEqual([]);
  await write(session(author), { action: "delete", post: target });
  expect((await reposts(follower, { offset: 0 })).items).toEqual([]);
  await toggleRepost(follower, target, false);
  expect(await ownReposts(follower)).toEqual([]);
});
it("uses the reader's review view for film reposts and keeps only references", async () => {
  const ctx = session(reader);
  const target = "00000000-0000-4000-8000-000000000006";
  const from = ctx.supabase.from;
  let visible = true;
  const row = { id: target, user_id: author, body: "A review", contains_spoilers: true };
  Object.assign(ctx.supabase, {
    from: (table: "review_feed" | "profiles" | "follows") => {
      if (table !== "review_feed") return from(table);
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: () => ({ data: visible ? row : null }),
        in: () => ({ data: visible ? [row] : [] }),
      };
      return query;
    },
  });
  await toggleRepost(ctx, target, true);
  expect([...objects.keys()]).toEqual([
    "reposts/" + reader + "." + target,
    "alerts/" + author + "/repost." + reader + "." + target + ".item",
  ]);
  expect([...objects.values()]).toEqual(["{}", "{}"]);
  expect((await reposts(ctx, { author: reader, offset: 0 })).items[0]?.review).toMatchObject({
    body: "A review",
    containsSpoilers: true,
  });
  visible = false;
  expect((await reposts(ctx, { offset: 0 })).items).toHaveLength(0);
  await expect(toggleRepost(ctx, target, true)).rejects.toThrow();
  await toggleRepost(ctx, target, false);
  expect(await ownReposts(ctx)).toEqual([]);
  // Historical alerts retain no review text and still respect loss of access.
  const { signals } = await import("@/lib/text-posts.server");
  expect(await signals(ctx)).toEqual([]);
  expect([...objects.keys()]).toEqual([
    "alerts/" + author + "/repost." + reader + "." + target + ".item",
  ]);
});
it("restricts media to permitted viewers, preserves images on edits and cleans up", async () => {
  const { images } = await import("@/lib/text-posts.server");
  const me = session(author),
    other = session(reader, true);
  await write(me, { ...publish, body: "", photos: ["jpeg1", "jpeg2"] });
  const post = (await read(me, { offset: 0, media: true })).items[0]!.id;
  await expect(images(session(reader), post)).rejects.toThrow();
  expect(await images(other, post)).toEqual(["jpeg1", "jpeg2"]);
  const edit = { action: "edit", post, body: "yeni", spoiler: true, audience: "closed" } as const;
  await expect(write(other, edit)).rejects.toThrow();
  await write(me, edit);
  expect(await versions(me, post)).toMatchObject([{ body: "", photos: 2 }]);
  await expect(versions(other, post)).rejects.toThrow();
  expect((await read(other, { id: post, offset: 0 })).items[0]).toMatchObject({
    body: "yeni",
    photoCount: 2,
    edited: true,
    canReply: false,
  });
  await expect(
    write(other, { action: "reply", post, parent: null, body: "test" }),
  ).rejects.toThrow();
  await write(me, { action: "delete", post });
  expect(objects.size).toBe(0);
});
it("stores one ballot per member and validates quotes", async () => {
  const me = session(author),
    other = session(reader, true);
  await write(me, { ...publish, poll: ["A", "B"] });
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await expect(write(session(reader), { ...publish, quote: post })).rejects.toThrow();
  await write(other, { ...publish, quote: post });
  await expect(write(other, { action: "vote", post, choice: 2 })).rejects.toThrow();
  await write(other, { action: "vote", post, choice: 1 });
  await expect(write(other, { action: "vote", post, choice: 0 })).rejects.toThrow();
  expect((await read(other, { id: post, offset: 0 })).items[0]!.poll).toMatchObject({
    choice: 1,
    counts: [0, 1],
  });
});
it("limits reply changes to their author and paginates nested replies", async () => {
  const me = session(author),
    other = session(reader, true);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await write(other, { action: "reply", post, parent: null, body: "a" });
  const comment = (await read(me, { offset: 0, id: post })).items[0]!.replies[0]!.id;
  await write(other, { action: "editReply", post, comment, body: "b", spoiler: true });
  await write(me, { action: "likeReply", post, comment, liked: true });
  await expect(write(me, { action: "deleteReply", post, comment })).rejects.toThrow();
  for (let i = 0; i < 25; i++)
    await write(me, { action: "reply", post, parent: comment, body: String(i) });
  const latest = (await read(me, { offset: 0, id: post })).items[0]!;
  expect(latest.moreReplies).toBe(true);
  expect(latest.replies).toHaveLength(25);
  expect(
    (await read(me, { offset: 0, id: post, replyOffset: 25 })).items[0]!.replies[0],
  ).toMatchObject({ body: "b", liked: true, spoiler: true, edited: true });
  await write(other, { action: "deleteReply", post, comment });
  expect((await read(me, { offset: 0, id: post })).items[0]!.replyCount).toBe(25);
});
it("delivers quotes and reposts to the original owner without copying post text", async () => {
  const { signals } = await import("@/lib/text-posts.server");
  const me = session(author),
    other = session(reader, true);
  await write(me, publish);
  const quote = (await read(me, { offset: 0 })).items[0]!.id;
  await write(other, { ...publish, quote });
  await toggleRepost(other, quote, true);
  expect((await signals(me)).map((e) => e.kind).sort()).toEqual(["quote", "repost"]);
  expect(await signals(other)).toEqual([]);
  expect(JSON.stringify(await signals(me))).not.toContain("muazzam");
});
it("keeps notification receipts isolated by authenticated account", async () => {
  const { receipts } = await import("@/lib/text-posts.server");
  const state = {
    read: ["comment:my-post:2026-12-28T00:00:00+00:00"],
    removed: ["alert:quote.id"],
  };
  await receipts(session(author), state);
  expect(await receipts(session(author))).toEqual(state);
  expect(await receipts(session(reader))).toEqual({ read: [], removed: [] });
});
it("only filters personal film-free activity for the current viewer", async () => {
  const me = session(author),
    other = session(reader, true);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await write(other, { action: "like", post, liked: true });
  await write(other, { action: "reply", post, body: "ok", parent: null });
  for (const personal of ["likes", "replies"] as const) {
    expect((await read(other, { offset: 0, personal })).items).toHaveLength(1);
    expect((await read(me, { offset: 0, personal })).items).toHaveLength(0);
  }
});
it("makes profile showcases opt-in and checks privacy on every read", async () => {
  const { readShowcase, publishShowcase } = await import("@/lib/text-posts.server");
  const me = session(author),
    other = session(reader, true);
  const data = { cover: "jpeg", favorites: [], lists: [], pins: [] };
  expect(await readShowcase(me, author)).toBeNull();
  await publishShowcase(me, data);
  expect(await readShowcase(session(reader), author)).toBeNull();
  expect(await readShowcase(other, author)).toEqual(data);
  await expect(
    publishShowcase(other, { ...data, pins: ["post:" + author + "_" + author] }),
  ).rejects.toThrow();
  await publishShowcase(me, null);
  expect(await readShowcase(other, author)).toBeNull();
});
it("isolates optional library backups and rejects mismatched owner IDs", async () => {
  const { privateBackup } = await import("@/lib/text-posts.server");
  const me = session(author),
    other = session(reader, true);
  const backup = JSON.stringify({
    version: 1,
    userId: author,
    lists: [],
    pins: [],
    favorites: [],
    saved: ["film"],
    goals: {},
    rewatches: {},
  });
  await privateBackup(me, backup);
  expect((await privateBackup(me))?.saved).toEqual(["film"]);
  await expect(privateBackup(other)).rejects.toThrow();
  await expect(privateBackup(other, backup)).rejects.toThrow();
  await privateBackup(me, null);
  expect(objects.size).toBe(0);
});
it("enforces blocks for private followers even with a direct post ID", async () => {
  await write(session(author), publish);
  const id = (await read(session(author), { offset: 0 })).items[0]!.id;
  objects.set("preferences/" + author + "/00000000000001", JSON.stringify({ blocked: [reader] }));
  tables["blocks"]!.push({ blocker_id: author, blocked_id: reader });
  const viewer = session(reader, true);
  expect((await read(viewer, { offset: 0, id })).items).toHaveLength(0);
  await expect(toggleRepost(viewer, id, true)).rejects.toThrow();
  await expect(write(viewer, { action: "like", liked: true, post: id })).rejects.toThrow();
});

it("updates selected showcase sections without reviving a removed publication", async () => {
  const { publishShowcase, readShowcase } = await import("@/lib/text-posts.server");
  const me = session(author),
    viewer = session(reader, true);
  const data = { cover: "first", autoKey: crypto.randomUUID(), pins: [], favorites: [], lists: [] };
  await publishShowcase(me, data);
  expect(await publishShowcase(me, { ...data, cover: "changed" }, true)).toBe(true);
  expect((await readShowcase(viewer, author))?.cover).toBe("changed");
  expect(await readShowcase(viewer, author)).not.toHaveProperty("autoKey");
  await publishShowcase(me, null);
  expect(await publishShowcase(me, data, true)).toBe(false);
  expect(await readShowcase(viewer, author)).toBeNull();
});
it("merges automatic profile edits, keeps private accounts gated and unpublishes a list", async () => {
  const { updateSharedProfile, readShowcase } = await import("@/lib/text-posts.server");
  const me = session(author),
    follower = session(reader, true);
  await updateSharedProfile(me, { cover: "new", lists: [{ name: "Cinema", films: [] }] });
  await updateSharedProfile(me, { initial: true, cover: "older" });
  await updateSharedProfile(me, { pins: [] });
  expect(await readShowcase(session(reader), author)).toBeNull();
  expect(await readShowcase(follower, author)).toMatchObject({
    cover: "new",
    lists: [{ name: "Cinema", films: [] }],
  });
  await updateSharedProfile(me, { remove: ["Cinema"] });
  expect(await readShowcase(follower, author)).toMatchObject({ cover: "new", lists: [] });
  await updateSharedProfile(me, { cover: "" });
  expect((await readShowcase(follower, author))?.cover).toBe("");
});

it("defaults likes to private, limits visibility changes to the owner and respects private authors", async () => {
  const { likeAudience } = await import("@/lib/text-posts.server");
  const me = session(author),
    viewer = session(reader, true);
  expect(await likeAudience(me, author)).toBe("private");
  expect(await likeAudience(viewer, author)).toBeNull();
  await expect(likeAudience(viewer, author, "public")).rejects.toThrow();
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await write(viewer, { action: "like", post, liked: true });
  const filter = { offset: 0, personal: "likes", likesOwner: reader } as const;
  await expect(read(me, filter)).rejects.toThrow();
  await likeAudience(viewer, reader, "followers");
  expect(await likeAudience(me, reader)).toBeNull();
  await likeAudience(viewer, reader, "public");
  expect((await read(me, filter)).items[0]).toMatchObject({ id: post, liked: false });
  expect((await read(session("stranger"), filter)).items).toHaveLength(0);
  await likeAudience(me, author, "public");
  expect(await likeAudience(session(reader), author)).toBeNull();
  expect(await likeAudience(viewer, author)).toBe("public");
  await likeAudience(me, author, "followers");
  expect(await likeAudience(viewer, author)).toBe("followers");
  await likeAudience(me, author, "private");
  expect(await likeAudience(viewer, author)).toBeNull();
});

it("shows post reactions without opening profile history and filters both block directions", async () => {
  const { postLikers, likeAudience } = await import("@/lib/text-posts.server");
  const me = session(author),
    visitor = session(reader, true);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await write(visitor, { action: "like", post, liked: true });
  expect(await likeAudience(me, reader)).toBeNull();
  expect((await postLikers(me, post, 0)).items.map((p) => p.id)).toEqual([reader]);
  await expect(postLikers(session(reader), post, 0)).rejects.toThrow();
  for (const [blocker_id, blocked_id] of [
    [author, reader],
    [reader, author],
  ] as const) {
    tables["blocks"]!.push({ blocker_id, blocked_id });
    expect((await postLikers(me, post, 0)).items).toEqual([]);
    expect(await textActivity(me)).toEqual([]);
    tables["blocks"]!.pop();
  }
  await write(visitor, { action: "like", post, liked: false });
  expect((await postLikers(me, post, 0)).items).toEqual([]);
});

it("requires review access before revealing any reactions and scopes by review", async () => {
  const { postLikers } = await import("@/lib/text-posts.server");
  tables["reviews"] = [{ id: "visible" }];
  tables["review_likes"] = [
    { user_id: reader, review_id: "visible" },
    { user_id: author, review_id: "other" },
  ];
  try {
    await expect(postLikers(session(author), "hidden", 0)).rejects.toThrow();
    expect((await postLikers(session(author), "visible", 0)).items.map((m) => m.id)).toEqual([
      reader,
    ]);
    tables["blocks"]!.push({ blocker_id: reader, blocked_id: author });
    expect((await postLikers(session(author), "visible", 0)).items).toEqual([]);
  } finally {
    delete tables["reviews"];
    delete tables["review_likes"];
  }
});
it("removes the reported reply separately from its parent post", async () => {
  const { removeReportedPost } = await import("@/lib/text-posts.server");
  const me = session(author);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  await write(session(reader, true), { action: "reply", post, parent: null, body: "check" });
  const reply = (await read(me, { offset: 0, id: post })).items[0]!.replies[0]!.id;
  await expect(removeReportedPost(post, author, reply)).rejects.toThrow();
  await removeReportedPost(post, reader, reply);
  expect((await read(me, { offset: 0, id: post })).items[0]!.replyCount).toBe(0);
  await removeReportedPost(post, author);
  expect(objects.has("posts/" + post)).toBe(false);
});

it("returns only the confirmed post and keeps media out of the response", async () => {
  const result = await write(session(author), {
    ...publish,
    photos: ["jpeg1", "jpeg2"],
    poll: ["a", "b"],
  });
  expect(result).toMatchObject({
    body: publish.body,
    photoCount: 2,
    author: { id: author },
    poll: { counts: [0, 0], choice: -1 },
  });
  expect(objects.has("posts/" + result?.id)).toBe(true);
  expect(JSON.stringify(result)).not.toContain("jpeg1");
});
it("releases the cover before any film lookup and enforces profile access", async () => {
  const { readShowcaseHeader, publishShowcase } = await import("@/lib/text-posts.server");
  const me = session(author);
  await publishShowcase(me, { cover: "jpeg", lists: [], favorites: [], pins: [] });
  const spy = vi.spyOn(me.supabase, "from");
  expect(await readShowcaseHeader(me, author)).toMatchObject({ cover: "jpeg" });
  expect(spy).not.toHaveBeenCalledWith("films");
  expect(spy).not.toHaveBeenCalledWith("follows");
  expect(await readShowcaseHeader(session(reader), author)).toBeNull();
});
it("edits photos without replacing retained files and cleans them on delete", async () => {
  const me = session(author);
  await write(me, { ...publish, photos: ["first", "second"] });
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  const edit = { action: "edit", body: "", spoiler: false, post, photos: [1, "third"] } as const;
  const { images } = await import("@/lib/text-posts.server");
  await expect(write(session(reader, true), { ...edit, photos: [0] })).rejects.toThrow();
  await write(me, { ...edit, photos: [...edit.photos] });
  expect(await images(me, post)).toEqual(["second", "third"]);
  await expect(write(me, { ...edit, photos: [] })).rejects.toThrow();
  await write(me, { ...edit, body: "ok", photos: [] });
  expect(await images(me, post)).toEqual([]);
  await write(me, { action: "delete", post });
  expect(objects.size).toBe(0);
});
it("changes or removes unvoted polls and preserves existing votes", async () => {
  const me = session(author);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  const edit = { ...publish, action: "edit", post } as const;
  await write(me, { ...edit, poll: ["A", "B"] });
  await write(me, { ...edit, poll: null });
  expect((await read(me, { offset: 0 })).items[0]?.poll).toBeUndefined();
  await write(me, { ...edit, poll: ["B", "C"] });
  const vote = { action: "vote", post, choice: 0 } as const;
  await expect(write(me, { ...vote, options: ["A", "B"] })).rejects.toThrow();
  await write(me, { ...vote, options: ["B", "C"] });
  await expect(write(me, { ...edit, poll: null })).rejects.toThrow();
  await write(me, { ...edit, body: "updated" });
  expect((await read(me, { offset: 0 })).items[0]?.poll?.counts).toEqual([1, 0]);
});
it("discovers only public shared lists and respects blocks and withdrawal", async () => {
  const { publicShelves, updateSharedProfile } = await import("@/lib/text-posts.server");
  const viewer = session(author),
    owner = session(reader);
  const profile = { user_id: reader, username: "cine", display_name: "Cine", is_private: false };
  tables["profiles"] = [profile as unknown as Record<string, string>];
  tables["films"] = [{ id: "f", title: "Arrival", source: "tmdb" }];
  try {
    await updateSharedProfile(owner, { lists: [{ name: "İzle", films: ["f"] }] });
    expect((await publicShelves(viewer, "izle", 0)).items[0]).toMatchObject({
      name: "İzle",
      username: "cine",
    });
    expect((await publicShelves(viewer, "Arrival", 0)).items).toHaveLength(1);
    profile.is_private = true;
    expect((await publicShelves(viewer, "", 0)).items).toHaveLength(0);
    profile.is_private = false;
    tables["blocks"]!.push({ blocker_id: author, blocked_id: reader });
    expect((await publicShelves(viewer, "", 0)).items).toHaveLength(0);
    tables["blocks"]!.pop();
    await updateSharedProfile(owner, { remove: ["İzle"] });
    expect((await publicShelves(viewer, "", 0)).items).toHaveLength(0);
  } finally {
    delete tables["profiles"];
    delete tables["films"];
  }
});
it("keeps only five previous post versions private and removes them with the post", async () => {
  const me = session(author),
    viewer = session(reader, true);
  await write(me, publish);
  const post = (await read(me, { offset: 0 })).items[0]!.id;
  for (let i = 1; i <= 7; i++) {
    await write(me, { action: "edit", post, body: "Edit " + i, spoiler: false });
  }
  expect((await versions(me, post)).map((v) => v.body)).toEqual([
    "Edit 6",
    "Edit 5",
    "Edit 4",
    "Edit 3",
    "Edit 2",
  ]);
  await expect(versions(viewer, post)).rejects.toThrow();
  expect((await read(viewer, { id: post, offset: 0 })).items[0]).not.toHaveProperty("history");
  await write(me, { action: "delete", post });
  expect(objects.size).toBe(0);
});
