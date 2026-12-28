import { expect, it, vi } from "vitest";
import { incomingReviewLikes } from "@/lib/text-posts.server";
const { eq, neq } = vi.hoisted(() => ({ eq: vi.fn(), neq: vi.fn() }));
vi.mock("@/lib/blocks.server", () => ({ excluded: async () => new Set(["blocked"]) }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => {
      const chain = {
        select: () => chain,
        eq: (k: string, v: string) => {
          eq(k, v);
          return chain;
        },
        neq: (k: string, v: string) => {
          neq(k, v);
          return chain;
        },
        order: () => chain,
        limit: async () => ({
          error: null,
          data: ["private", "me", "blocked", "unrelated"].map((user_id) => ({
            user_id,
            created_at: "today",
            review_id: "review",
            reviews: { user_id: user_id === "unrelated" ? "other" : "me" },
          })),
        }),
      };
      return chain;
    },
  },
}));
it("only names other unblocked users on the authenticated author's own reviews", async () => {
  const result = await incomingReviewLikes({ userId: "me" } as Parameters<
    typeof incomingReviewLikes
  >[0]);
  expect(eq).toHaveBeenCalledWith("reviews.user_id", "me");
  expect(neq).toHaveBeenCalledWith("user_id", "me");
  expect(result).toEqual([{ user_id: "private", created_at: "today", review_id: "review" }]);
});
