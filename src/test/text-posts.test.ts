import { expect, it, vi, beforeEach } from "vitest";
import {
  read,
  write,
  textActivity,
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
          .map((k) => ({ name: k.slice(folder.length + 1), created_at: "2026-12-27T10:00:00Z" })),
      }),
    }),
  };
  return { storage, objects };
});
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { storage } }));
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
beforeEach(() => objects.clear());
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
  expect([...objects.values()]).toEqual(["{}"]);
  expect((await reposts(ctx, { author: reader, offset: 0 })).items[0]?.review).toMatchObject({
    body: "A review",
    containsSpoilers: true,
  });
  visible = false;
  expect((await reposts(ctx, { offset: 0 })).items).toHaveLength(0);
  await expect(toggleRepost(ctx, target, true)).rejects.toThrow();
  await toggleRepost(ctx, target, false);
  expect(objects.size).toBe(0);
});
