vi.mock("@/lib/text-posts.functions", () => ({
  discoverLists: async () => ({ items: [], next: null }),
}));
import { TMDB_GENRES } from "@/lib/discovery";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchBox } from "@/components/search";
import { cleanLibrary, retiredFilm } from "@/lib/retired-films";
import type { Preferences } from "@/hooks/use-library";
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "member" }) }));
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({ prefs: { history: [], lists: [] } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (s: string) => s }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/picks", () => ({ QuickAdd: () => null, HideWatched: () => null }));
vi.mock("@/components/people", () => ({ People: () => null }));
vi.mock("@/components/posts", () => ({ Posts: () => null }));
vi.mock("@/components/review-card", () => ({ ReviewCard: () => null }));
vi.mock("@/components/poster", () => ({ Poster: () => null }));
vi.mock("@/components/cinema", () => ({
  Artist: ({ name }: { name: string }) => <span>{name}</span>,
}));
vi.mock("@/lib/api", () => ({
  sharedCatalogue: async () => [],
  reviewPage: async () => ({ items: [], more: false }),
}));
vi.mock("@/lib/films.functions", () => ({
  searchFilms: vi.fn(async () => ({
    results: [
      { ref: "tmdb-20", title: "Film 20" },
      { ref: "tmdb-21", title: "Film 21" },
    ],
    more: false,
  })),
  searchArtists: async () => ({ items: [], more: false }),
}));
it("displays three rows of vertical film previews and expands only the selected category", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  const root = createRoot(el);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["discovery", "member", "", "Trending", "tr", ""], {
    pages: [
      {
        results: Array.from({ length: 20 }, (_, i) => ({ ref: "tmdb-" + i, title: "Film " + i })),
        more: false,
      },
    ],
    pageParams: [1],
  });
  for (const [id, genre] of Object.entries(TMDB_GENRES)) {
    const match = { ref: "tmdb-" + id, title: "Selected " + genre, genres: [genre] };
    client.setQueryData(["discovery", "member", "", "Trending", "tr", genre], {
      pages: [
        { results: [match, { ref: "other", title: "Wrong", genres: [] }], more: true },
        { results: [match], more: false },
      ],
      pageParams: [1, 2],
    });
  }
  client.setQueryData(["artists", "", "tr"], {
    pages: [
      {
        items: [
          { id: 1, name: "Actor A", department: "Acting" },
          ...Array.from({ length: 10 }, (_, i) => ({
            id: i + 2,
            name: "Director " + i,
            department: "Directing",
          })),
        ],
        more: false,
      },
    ],
    pageParams: [1],
  });
  const click = (label: string) =>
    act(() => {
      Array.from(el.querySelectorAll("button"))
        .find((b) => b.textContent === label)!
        .click();
    });
  try {
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <SearchBox />
        </QueryClientProvider>,
      ),
    );
    expect(el.querySelectorAll("a")).toHaveLength(9);
    expect(el.querySelector(".snap-x")).toBeNull();
    const grid = el.querySelector("a")!.parentElement!.parentElement!;
    expect(grid.classList.contains("grid")).toBe(true);
    Object.defineProperty(grid, "clientWidth", { value: 700 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(el.querySelectorAll("a")).toHaveLength(15);
    click("Hepsini göster");
    expect(el.querySelectorAll("a")).toHaveLength(20);
    expect(el.querySelector(".snap-x")).toBeNull();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const select = el.querySelector<HTMLButtonElement>('button[aria-label="Genre"]')!;
    for (const genre of [...Object.values(TMDB_GENRES), ""]) {
      await act(async () => {
        select.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        );
      });
      const option = Array.from(
        document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
      ).find((o) => o.textContent === (genre || "All genres"));
      expect(option).toBeDefined();
      await act(async () => option!.click());
      expect(el.querySelectorAll("a")).toHaveLength(genre ? 1 : 20);
      expect(el.querySelector("a")?.textContent).toContain(genre ? "Selected " + genre : "Film 0");
    }
    click("Yönetmenler");
    expect(el.textContent).not.toContain("Actor A");
    expect(el.textContent).toContain("Director 0");
    expect(el.textContent).not.toContain("Director 9");
    click("Hepsini göster");
    expect(el.textContent).toContain("Director 9");
    click("Oyuncular");
    expect(el.textContent).toContain("Actor A");
    expect(el.textContent).not.toContain("Director 0");
  } finally {
    act(() => root.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
it("removes only the ten old references, even for real films with the same name", () => {
  const old = Array.from({ length: 10 }, (_, i) => ({
    ref: "f0000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
    title: "Same",
  }));
  const real = { ref: "tmdb-123", title: "Same" };
  const films = [...old, real];
  const data = cleanLibrary({
    favorites: films,
    recent: films,
    lists: [{ name: "x", films }],
    dismissed: films.map((f) => f.ref),
    rewatches: Object.fromEntries(films.map((f) => [f.ref, ["2026-01-01"]])),
  } as Preferences);
  expect(data.favorites).toEqual([real]);
  expect(data.recent).toEqual([real]);
  expect(data.lists[0]?.films).toEqual([real]);
  expect(data.dismissed).toEqual([real.ref]);
  expect(Object.keys(data.rewatches)).toEqual([real.ref]);
  expect(retiredFilm("f0000000-0000-4000-8000-000000000011")).toBe(false);
});

it("loads the next page only after expanding and reaching the grid end", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let reachEnd: (() => void) | undefined;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        reachEnd = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  const el = document.createElement("div");
  const root = createRoot(el);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["discovery", "member", "", "Trending", "tr", ""], {
    pages: [
      {
        results: Array.from({ length: 20 }, (_, i) => ({
          ref: "tmdb-" + (i + 1),
          title: "Film " + (i + 1),
        })),
        more: true,
      },
    ],
    pageParams: [1],
  });
  try {
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <SearchBox />
        </QueryClientProvider>,
      ),
    );
    expect(reachEnd).toBeUndefined();
    act(() =>
      Array.from(el.querySelectorAll("button"))
        .find((b) => b.textContent === "Hepsini göster")!
        .click(),
    );
    expect(reachEnd).toBeDefined();
    await act(async () => {
      reachEnd!();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(el.querySelectorAll("a")).toHaveLength(21);
    expect(el.textContent).toContain("Film 21");
    expect(el.textContent).not.toContain("Load more");
  } finally {
    act(() => root.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
