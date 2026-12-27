import { expect, it, vi, beforeEach } from "vitest";
import { read, write, textActivity } from "@/lib/text-posts.server";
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
