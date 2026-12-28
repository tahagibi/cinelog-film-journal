import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LikedTimeline } from "@/components/timeline";
import { reviewPage } from "@/lib/api";
import { readText, listReposts } from "@/lib/text-posts.functions";

vi.mock("@/hooks/use-social", () => ({
  useSocial: () => ({ userId: "me", tr: true, state: { isPending: false } }),
}));
vi.mock("@/hooks/use-exclusions", () => ({ useExclusions: () => [] }));
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({ prefs: { muted: [], hiddenReviews: [] } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (s: string) => s }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/social", () => ({ community: vi.fn() }));
vi.mock("@/lib/api", () => ({
  reviewPage: vi.fn(async () => ({
    items: [{ id: "r1", userId: "other", createdAt: "2026-12-28", body: "Full review" }],
    more: false,
  })),
}));
vi.mock("@/lib/text-posts.functions", () => ({
  likedReviews: vi.fn(),
  listReposts: vi.fn(),
  readText: vi.fn(async () => ({
    items: [{ id: "p1", created: "2026-12-27", author: { id: "other" }, body: "Text post" }],
    next: null,
  })),
}));
vi.mock("@/components/journal", () => ({ More: () => null }));
vi.mock("@/components/review-card", () => ({
  ReviewCard: ({ review }: { review: { body: string } }) => <article>{review.body}</article>,
}));
vi.mock("@/components/posts", () => ({
  PostCard: ({ post }: { post: { body: string } }) => <article>{post.body}</article>,
}));
it("renders liked reviews and plain posts together without unrelated reposts", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  const root = createRoot(el);
  const client = new QueryClient();
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <LikedTimeline />
        </QueryClientProvider>,
      ),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(reviewPage).toHaveBeenCalledWith({ liked: true }, 0);
    expect(readText).toHaveBeenCalledWith({ data: expect.objectContaining({ personal: "likes" }) });
    expect(listReposts).not.toHaveBeenCalled();
    expect(Array.from(el.querySelectorAll("article"), (article) => article.textContent)).toEqual([
      "Full review",
      "Text post",
    ]);
  } finally {
    act(() => root.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
