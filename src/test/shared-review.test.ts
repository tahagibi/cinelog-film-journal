import { beforeEach, it, expect, vi } from "vitest";
import { resolveShares, mayMiss, reference } from "@/lib/shared-post.server";

const db = vi.hoisted(() => ({
  private: true,
  exists: true,
  spoiler: false,
  followers: ["friend"],
  blocked: new Set<string>(),
}));
vi.mock("@/lib/blocks.server", () => ({ excluded: async () => db.blocked }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: () => ({ data: { is_private: db.private } }),
        in: () => ({
          data:
            table === "reviews"
              ? db.exists
                ? [{ id: "review", user_id: "creator" }]
                : []
              : db.followers.map((follower_id) => ({ follower_id })),
        }),
      };
      return q;
    },
  },
}));
function viewer(userId: string) {
  return {
    userId,
    supabase: {
      from: (table: string) => {
        const q = {
          select: () => q,
          eq: () => q,
          maybeSingle: () => ({ data: { user_id: "creator" } }),
          in: () => ({
            data:
              table === "profiles"
                ? [
                    {
                      user_id: "creator",
                      username: "director",
                      display_name: "Director",
                      is_private: db.private,
                      avatar_url: "portrait",
                    },
                  ]
                : table === "follows"
                  ? db.followers.includes(userId)
                    ? [{ following_id: "creator", status: "accepted" }]
                    : []
                  : [
                      {
                        id: "review",
                        user_id: "creator",
                        body: "private body",
                        film_title: "private film",
                        film_poster_url: "poster",
                        contains_spoilers: db.spoiler,
                      },
                    ],
          }),
        };
        return q;
      },
    },
  } as unknown as Parameters<typeof resolveShares>[0];
}
beforeEach(() => {
  db.private = true;
  db.exists = true;
  db.spoiler = false;
  db.blocked.clear();
});
it("keeps the sender's likes out of a forwarded review and rechecks access on every view", async () => {
  const ref = await reference(viewer("friend"), "review");
  expect(ref).toEqual({ target: "review", author: "creator" });
  const read = async () => (await resolveShares(viewer("visitor"), [ref])).get("review");
  expect(await read()).toEqual({ state: "private", username: "director" });
  await expect(reference(viewer("visitor"), "review")).rejects.toThrow();
  db.private = false;
  expect(await read()).toMatchObject({
    state: "open",
    body: "private body",
    title: "private film",
  });
  db.spoiler = true;
  expect(await read()).toMatchObject({ state: "open", body: "", spoiler: true });
  db.private = true;
  expect(await read()).toEqual({ state: "private", username: "director" });
  db.blocked.add("creator");
  expect(await read()).toEqual({ state: "unavailable" });
  db.blocked.clear();
  db.exists = false;
  expect(await read()).toEqual({ state: "deleted" });
});
it("preflights all selected recipients without identifying the inaccessible group members", async () => {
  expect(await mayMiss("creator", ["friend", "creator"])).toBe(false);
  expect(await mayMiss("creator", ["friend", "visitor"])).toBe(true);
  db.private = false;
  expect(await mayMiss("creator", ["visitor"])).toBe(false);
  db.blocked.add("visitor");
  expect(await mayMiss("creator", ["visitor"])).toBe(true);
});
