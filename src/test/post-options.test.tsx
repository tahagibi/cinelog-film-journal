vi.mock("@/lib/films.functions", () => ({ ensureFilm: vi.fn(), searchFilms: vi.fn() }));
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { PostCard } from "@/components/posts";
import type { Post } from "@/lib/social";
vi.mock("@/hooks/use-social", () => ({ useSocial: () => ({ userId: "me", tr: true, state: {} }) }));
vi.mock("@/hooks/use-exclusions", () => ({ useExclusions: () => [] }));
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({ prefs: { pins: [], saved: [], muted: [], hiddenReviews: [] } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (s: string) => s }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children: ReactNode;
    to: string;
    search?: { post: string };
  }) => <a href={to + (search?.post ?? "")}>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat.functions", () => ({ changeChat: vi.fn(), checkShare: vi.fn() }));
vi.mock("@/lib/text-posts.functions", () => ({
  readText: vi.fn(),
  writeText: vi.fn(),
  loadPostPhotos: vi.fn(),
}));
vi.mock("@/components/reposts", () => ({ RepostButton: () => null }));
vi.mock("@/components/report", () => ({ Report: () => null }));
vi.mock("@/components/review-composer", () => ({ ReviewComposer: () => null }));
vi.mock("@/components/journal", () => ({ More: () => null }));
it("keeps the original below the new post, protects spoilers and limits management to owners", async () => {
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
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const post: Post = {
    id: "me_1",
    quote: "other_1",
    body: "My text",
    author: { id: "me", name: "Member", username: "member", photo: null },
    created: new Date().toISOString(),
    spoiler: false,
    photo: null,
    original: null,
    repost: false,
    review: null,
    liked: false,
    likes: 0,
    replies: [],
  };
  const original = {
    ...post,
    id: "other_1",
    author: { ...post.author, id: "other" },
    body: "Source text",
  };
  client.setQueryData(["text-posts", "me", "quote", original.id], original);
  client.setQueryData(["reviews", "detail", "film", "me"], {
    userId: "other",
    authorName: "Writer",
    authorUsername: "writer",
    body: "Hidden text\nSecond\nThird\nLast line",
    filmTitle: "Arrival",
    rating: 4,
    containsSpoilers: true,
  });
  const render = async (item: Post, feedPin = false) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <PostCard key={item.id} post={item} feedPin={feedPin} />
        </QueryClientProvider>,
      ),
    );
  };
  const menu = async () => {
    await act(async () => {
      el.querySelector<HTMLButtonElement>(
        'button[aria-label="Gönderi seçenekleri"]',
      )!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
  };
  try {
    await render({ ...post, id: "outer_hidden", spoiler: true });
    expect(el.textContent).toContain("Source text");
    expect(el.textContent).not.toContain("My text");
    client.setQueryData(["text-posts", "me", "quote", "secret_1"], {
      ...original,
      id: "secret_1",
      spoiler: true,
    });
    await render({ ...post, id: "outer_visible", quote: "secret_1" });
    expect(el.textContent).toContain("My text");
    expect(el.textContent).not.toContain("Source text");
    const inlineReveal = Array.from(el.querySelectorAll("button")).find(
      (b) => b.textContent === "Spoilerı göster",
    )!;
    await act(async () => inlineReveal.click());
    expect(el.textContent).toContain("Source text");
    const { OFFICIAL } = await import("@/lib/official");
    await render(
      {
        ...post,
        id: OFFICIAL + "_1",
        author: { id: OFFICIAL, name: "CineLog", username: "cinelog", photo: null },
      },
      true,
    );
    const card = el.querySelector("article")!;
    expect(card.textContent).toContain("Sabitlenmiş gönderi");
    expect(
      card
        .querySelector("strong")
        ?.parentElement?.querySelector('[aria-label="Resmî CineLog hesabı"]'),
    ).not.toBeNull();
    expect(card.querySelector("time")?.textContent).toContain("@cinelog");
    await render(post);
    expect(el.textContent).not.toContain("Sabitlenmiş gönderi");
    expect(el.textContent).toMatch(/My text.*Source text/);
    expect(el.querySelector('a[href="/feedother_1"]')).not.toBeNull();
    expect(el.textContent).not.toContain("Düzenle");
    expect(el.querySelector('button[aria-label="Bağlantıyı kopyala"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Mesajla gönder"] svg')).not.toBeNull();
    await menu();
    const items = Array.from(document.querySelectorAll<HTMLElement>("[role=menuitem]"));
    expect(items.map((i) => i.textContent)).toEqual(["Düzenle", "Sil", "Bağlantıyı kopyala"]);
    await act(async () => items[0]!.click());
    expect(document.querySelector("textarea")?.value).toBe(post.body);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector('input[accept="image/*"]')).not.toBeNull();
    await act(async () =>
      Array.from(dialog.querySelectorAll("button"))
        .find((b) => b.textContent === "+ Anket")!
        .click(),
    );
    expect(dialog.querySelectorAll('input[aria-label^="Seçenek "]')).toHaveLength(2);
    await act(async () =>
      Array.from(dialog.querySelectorAll("button"))
        .find((b) => b.textContent === "Anketi kaldır")!
        .click(),
    );
    expect(dialog.querySelectorAll('input[aria-label^="Seçenek "]')).toHaveLength(0);
    await render({ ...original, quote: "film" });
    expect(el.textContent).toContain("Arrival");
    const spoiler = el.querySelector('p[aria-hidden="true"]')!;
    expect(spoiler.textContent).toBe("Hidden text\nSecond\nThird\nLast line");
    expect(spoiler.className).toContain("blur-[6px]");
    expect(spoiler.className).not.toContain("line-clamp");
    const reveal = Array.from(el.querySelectorAll("button")).find(
      (b) => b.textContent === "Contains spoilers · Reveal",
    )!;
    expect(reveal.closest("a")).toBeNull();
    await act(async () => reveal.click());
    expect(spoiler.getAttribute("aria-hidden")).toBe("false");
    expect(spoiler.className).not.toContain("blur");
    expect(spoiler.textContent).toContain("Last line");
    expect(el.contains(reveal)).toBe(false);
    expect(el.querySelector('a[href="/review/$id"]')).not.toBeNull();
    await menu();
    expect(document.querySelector("[role=menu]")?.textContent).not.toMatch(/Düzenle|Sil/);
  } finally {
    act(() => root.unmount());
    el.remove();
    client.clear();
    vi.unstubAllGlobals();
  }
});
