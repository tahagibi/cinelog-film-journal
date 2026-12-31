import { expect, it, vi } from "vitest";
import { trendingReviews } from "@/lib/api";
const range = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => {
  const chain = {
    select: () => chain,
    gte: () => chain,
    lte: () => chain,
    order: () => chain,
    range,
  };
  return { supabase: { from: () => chain } };
});
it("allows a highly rated older review past the first 300 to trend", async () => {
  const row = { created_at: new Date().toISOString(), like_count: 1, helpful_avg: null };
  range
    .mockResolvedValueOnce({
      data: Array.from({ length: 300 }, (_, i) => ({ ...row, id: String(i) })),
    })
    .mockResolvedValueOnce({ data: [{ ...row, id: "winner", like_count: 200 }] });
  expect((await trendingReviews(1))[0]?.id).toBe("winner");
  expect(range).toHaveBeenLastCalledWith(300, 599);
});
