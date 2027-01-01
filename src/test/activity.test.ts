import { describe, expect, it, vi, beforeEach } from "vitest";
import { replyLink } from "@/lib/threads";
import { activity } from "@/lib/activity";
const alerts = vi.hoisted(() => vi.fn());
const reactions = vi.hoisted(() => vi.fn());
vi.mock("@/lib/text-posts.functions", () => ({ getReviewLikeEvents: reactions }));
const source = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: source, rpc: alerts },
}));
const created_at = "2026-12-27T13:40:26Z",
  user_id = "other",
  review_id = "review";
const parent = "12345678-1234-1234-1234-123456789012";
const actor = { user_id, display_name: "Mehmet", username: "mehmet" };
function sequence(...results: unknown[][]) {
  reactions.mockResolvedValueOnce(results.splice(1, 1)[0]);
  for (const data of results) {
    const chain: Record<string, unknown> = { data, error: null };
    for (const key of ["select", "eq", "neq", "ilike", "like", "order", "limit", "in"])
      chain[key] = () => chain;
    source.mockReturnValueOnce(chain);
  }
}
describe("Existing review activity", () => {
  beforeEach(() => {
    source.mockReset();
    alerts.mockResolvedValue({ data: [] });
  });
  it("links subscribed reviews without duplicating repeated ids", async () => {
    const row = { id: review_id, user_id, created_at };
    alerts.mockResolvedValueOnce({ data: [row, row] });
    sequence([], [], [], [], [], [], [], [actor]);
    expect(await activity("me", "john", {})).toMatchObject([
      { kind: "new_review", review: review_id, actor: { id: user_id } },
    ]);
  });
  it("combines reactions, recognizes own thread replies and skips other members' threads", async () => {
    const event = { created_at, user_id, review_id };
    const reply = { ...event, id: "child", body: replyLink(parent) + "hello" };
    sequence(
      [{ follower_id: user_id, status: "pending", created_at }],
      [event],
      [event],
      [reply],
      [{ id: parent, review_id }],
      [],
      [],
      [reply, { ...reply, id: "wrong", review_id: "another" }],
      [actor],
    );
    const items = await activity("me", "john", {});
    expect(items.map((i) => i.kind).sort()).toEqual(["helpful", "like", "reply", "request"]);
    expect(items.filter((i) => i.review)).toHaveLength(3);
  });
  it("matches complete handles, omits email fragments and does not infer acceptance from a public follow", async () => {
    const row = { created_at, user_id };
    sequence(
      [],
      [],
      [],
      [],
      [],
      [
        { ...row, id: "a", body: "hi @JOHN" },
        { ...row, id: "b", body: "@john2" },
        { ...row, id: "c", body: "test@john.org" },
      ],
      [],
      [{ following_id: user_id, created_at }],
      [actor],
    );
    const items = await activity("me", "john", { other: "older" });
    expect(items.map((i) => i.review)).toEqual(["a"]);
  });
  it("shows acceptance for a matching outgoing private request", async () => {
    sequence([], [], [], [], [], [], [], [{ following_id: user_id, created_at }], [actor]);
    expect((await activity("me", "john", { other: created_at }))[0]?.kind).toBe("accepted");
  });
});
