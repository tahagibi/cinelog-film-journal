import { describe, expect, it, vi, afterEach } from "vitest";
import { TMDB_GENRES, cataloguePicks, filterFilms, randomPick } from "@/lib/discovery";
import { searchMovies } from "@/lib/tmdb.server";

const films = ["a", "b", "c"].map((ref, i) => ({
  ref,
  title: ref,
  year: 2020 + i,
  genres: [i === 0 ? "Action" : "Drama"],
  posterUrl: null,
}));
const reviews = [
  { film_id: "a", rating: 4, created_at: "2020-01-01" },
  { film_id: "a", rating: 3, created_at: "2020-01-02" },
  { film_id: "b", rating: 5, created_at: "2025-01-01" },
];
const now = Date.parse("2025-01-01");
describe("Discovery", () => {
  it("sorts the catalogue by review volume, recency or average rating", () => {
    expect(cataloguePicks(films, reviews, "Popular", now)[0]?.ref).toBe("a");
    expect(cataloguePicks(films, reviews, "Trending", now)[0]?.ref).toBe("b");
    expect(cataloguePicks(films, reviews, "Top rated", now).map((f) => f.score)).toEqual([
      5,
      3.5,
      null,
    ]);
  });
  it("combines filters and includes unscored films only without a minimum", () => {
    const picks = cataloguePicks(films, reviews, "Popular", now);
    expect(filterFilms(picks, "Drama", "2021", 4).map((f) => f.ref)).toEqual(["b"]);
    expect(filterFilms(picks, "Drama", "2022", 1)).toEqual([]);
    expect(filterFilms(picks, "Drama", "", 0)).toHaveLength(2);
    expect(filterFilms(picks, "Action", "2021", 0)).toEqual([]);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it.each([
    ["Now playing", "/movie/now_playing"],
    ["Coming soon", "/movie/upcoming"],
    ["Popular", "/movie/popular"],
    ["Top rated", "/movie/top_rated"],
    ["Trending", "/trending/movie/week"],
  ] as const)("requests %s and converts ratings to five stars", async (category, path) => {
    vi.stubEnv("TMDB_API_KEY", "test");
    const fetcher = vi.fn(async (url: URL) => {
      expect(url.pathname).toBe("/3" + path);
      if (category === "Coming soon" || category === "Now playing")
        expect(url.searchParams.get("region")).toBe("TR");
      return {
        ok: true,
        json: async () => ({
          total_pages: 2,
          results: [
            { id: 7, title: "A", genre_ids: [28], vote_count: 9, vote_average: 8 },
            { id: 8, title: "B", vote_count: 0 },
          ],
        }),
      };
    });
    vi.stubGlobal("fetch", fetcher);
    const data = await searchMovies("", category, 1);
    expect(data.more).toBe(true);
    expect(data.results[0]).toMatchObject({ score: 4, genres: ["Action"], ref: "tmdb-7" });
    expect(data.results[1]?.score).toBeNull();
  });
  it.each(Object.entries(TMDB_GENRES))(
    "requests genre %s (%s) on subsequent pages",
    async (id, genre) => {
      vi.stubEnv("TMDB_API_KEY", "test");
      vi.stubGlobal("fetch", async (url: URL) => {
        expect(url.pathname).toBe("/3/discover/movie");
        expect(url.searchParams.get("with_genres")).toBe(id);
        expect(url.searchParams.get("page")).toBe("2");
        expect(url.searchParams.get("language")).toBe("tr-TR");
        return {
          ok: true,
          json: async () => ({
            total_pages: 4,
            results: [
              { id: 2, title: "match", genre_ids: [Number(id)] },
              { id: 3, title: "other", genre_ids: [-1] },
            ],
          }),
        };
      });
      const page = await searchMovies("", "Trending", 2, "tr-TR", genre);
      expect(page.more).toBe(true);
      expect(page.results.map((f) => f.title)).toEqual(["match"]);
    },
  );
  it("uses title search instead of category browsing when a term is present", async () => {
    vi.stubEnv("TMDB_API_KEY", "test");
    vi.stubGlobal("fetch", async (url: URL) => {
      expect(url.pathname).toBe("/3/search/movie");
      expect(url.searchParams.get("query")).toBe("Kış Uykusu");
      expect(url.searchParams.get("page")).toBe("2");
      return { ok: true, json: async () => ({ total_pages: 2, results: [] }) };
    });
    expect(await searchMovies("Kış Uykusu", "Popular", 2)).toEqual({ more: false, results: [] });
  });
});

describe("Discover random picks", () => {
  const items = cataloguePicks(films, reviews, "Trending", now);
  it("waits for the next page before repeating, then starts a new round without a consecutive repeat", () => {
    const history = items.map((f) => f.ref);
    expect(randomPick(items, history, "a", true)).toBeNull();
    const more = [...items, { ...items[0]!, ref: "d" }];
    const last = randomPick(more, history, "a", false)!;
    expect(last.ref).toBe("d");
    expect(last.history).toEqual([...history, "d"]);
    const next = randomPick(more, last.history, "d", false)!;
    expect(next.ref).not.toBe("d");
    expect(next.history).toEqual([next.ref]);
  });
  it("handles empty and single-result filters", () => {
    expect(randomPick([], [], "", false)).toBeNull();
    const single = items.slice(0, 1);
    const ref = single[0]!.ref;
    expect(randomPick(single, [ref], ref, true)).toBeNull();
    expect(randomPick(single, [ref], ref, false)?.ref).toBe(ref);
  });
});
