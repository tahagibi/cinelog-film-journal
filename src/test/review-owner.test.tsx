import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { ReviewCard } from "@/components/review-card";
import type { ReviewItem } from "@/lib/types";
const mocks = vi.hoisted(() => ({
  erase: vi.fn(),
  save: vi.fn(),
  update: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ deleteReview: mocks.erase, saveReview: mocks.save }));
vi.mock("@/hooks/use-me", () => ({
  useMe: () => ({ userId: "me" }),
  useFollowLinks: () => ({ isSuccess: false }),
}));
vi.mock("@/hooks/use-chat", () => ({ useChat: () => ({ userId: "me", tr: true, state: {} }) }));
vi.mock("@/hooks/use-exclusions", () => ({ useExclusions: () => [] }));
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({
    prefs: { pins: [], saved: [], muted: [], hiddenReviews: [] },
    update: mocks.update,
  }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (s: string) => s }) }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/components/posts", () => ({ Repost: () => null }));
vi.mock("@/components/picks", () => ({ QuickAdd: () => null }));
vi.mock("@/lib/device.functions", () => ({ submitReport: vi.fn() }));
vi.mock("@/components/mentions", () => ({ Mentions: () => null }));
vi.mock("@/components/emoji-picker", () => ({ EmojiPicker: () => null }));
vi.mock("@/components/follow-button", () => ({ FollowButton: () => null }));
it("only offers owner actions to the author, edits in place and requires confirmation to delete", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const client = new QueryClient();
  const review = {
    id: "review",
    filmId: "film",
    filmTitle: "Film",
    body: "Spoiler text",
    containsSpoilers: true,
    authorUsername: "writer",
    authorName: "Writer",
    rating: 3.5,
    createdAt: new Date().toISOString(),
    commentCount: 0,
    likeCount: 0,
  } as ReviewItem;
  const render = async (userId: string) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ReviewCard key={userId} review={{ ...review, userId }} />
        </QueryClientProvider>,
      ),
    );
  };
  const menu = async () => {
    await act(async () => {
      el.querySelector<HTMLButtonElement>(
        'button[aria-label="İnceleme seçenekleri"]',
      )!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
  };
  const click = async (text: string) => {
    await act(async () => {
      Array.from(document.querySelectorAll<HTMLElement>("[role=menuitem],button"))
        .find((b) => b.textContent === text)!
        .click();
    });
  };
  try {
    await render("other");
    expect(el.querySelector('button[aria-label="Bağlantıyı kopyala"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Mesajla gönder"] svg')).not.toBeNull();
    expect(el.textContent).not.toContain("Şikâyet et");
    await menu();
    expect(document.querySelector("[role=menu]")?.textContent).toContain("Bağlantıyı kopyala");
    expect(document.querySelector("[role=menu]")?.textContent).not.toContain("İncelemeyi");
    await click("Şikâyet et");
    expect(document.querySelector("[role=dialog]")?.textContent).toContain("Şikâyet et");
    await click("İptal");
    await render("me");
    await menu();
    expect(document.querySelector("[role=menu]")?.textContent).not.toContain("Şikâyet et");
    await click("İncelemeyi düzenle");
    expect(document.querySelector("textarea")?.value).toBe(review.body);
    await click("Save review");
    expect(mocks.save).toHaveBeenCalledWith(
      "me",
      "film",
      { body: review.body, rating: 3.5, contains_spoilers: true },
      "review",
    );
    await menu();
    await click("İncelemeyi sil");
    await click("Cancel");
    expect(mocks.erase).not.toHaveBeenCalled();
    await menu();
    await click("İncelemeyi sil");
    await click("Delete review");
    expect(mocks.erase).toHaveBeenCalledWith("review", "me");
    expect(mocks.navigate).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    el.remove();
    client.clear();
    vi.unstubAllGlobals();
  }
});
