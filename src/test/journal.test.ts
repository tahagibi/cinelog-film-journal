import { describe, expect, it, vi, afterEach } from "vitest";
import { pageNumbers, distribution, closeMatch, together, wrapped } from "@/lib/journal";
import { extraDetails, artistDetails, similarFilms } from "@/lib/tmdb.server";
import { votingOpen, pollRules, type Poll } from "@/lib/social";
import type { VaultEntry } from "@/lib/api";

const entry = (ref: string, rating: number): VaultEntry => ({
  film: {
    id: ref,
    ref,
    title: ref,
    year: 2025,
    genres: ["Drama"],
    cast: ["B"],
    directors: ["A"],
    runtime: 95,
    overview: "",
    posterUrl: null,
  },
  rating,
  watchedOn: "2025-05-11",
  hasNote: false,
});
describe("Journal", () => {
  it("keeps the first and final pages reachable beyond 500 films", () => {
    expect(pageNumbers(18, 750)).toEqual([1, 17, 18, 19, 25]);
    expect(pageNumbers(1, 30)).toEqual([1]);
    expect(pageNumbers(2, 61)).toEqual([1, 2, 3]);
  });
  it("uses half-star bins without treating absent ratings as zero", () => {
    const summary = distribution([0.5, 4, 4, 5, 0, 8, 3.7]);
    expect(summary.count).toBe(4);
    expect(summary.average).toBe(3.375);
    expect(summary.bins[7]).toBe(2);
    expect(distribution([]).average).toBeNull();
  });
  it("tolerates single key errors and diacritics", () => {
    expect(closeMatch("Kış Uykusu", "kis uykusu")).toBe(true);
    expect(closeMatch("Interstellar", "Interstelar")).toBe(true);
    expect(closeMatch("Interstellar", "Unrelated")).toBe(false);
  });
  it("does not recommend films watched by either person", () => {
    const a = entry("a", 5),
      b = entry("b", 4),
      c = entry("c", 5);
    const data = together([a], [a, b], [a.film, b.film, c.film]);
    expect(data).toEqual({
      comparisons: [{ film: a.film, mine: 5, theirs: 5 }],
      score: 100,
      shared: 1,
      picks: [c.film],
    });
    expect(together([], [], []).score).toBeNull();
  });
  it("only counts films in the requested year", () => {
    expect(
      wrapped([entry("a", 5), { ...entry("b", 4), watchedOn: "2024-11-10" }], 2025),
    ).toMatchObject({
      count: 1,
      minutes: 95,
      genre: "Drama",
      actor: "B",
      director: "A",
      month: "05",
    });
  });
});
describe("Poll controls", () => {
  const poll: Poll = {
    id: "p",
    owner: "a",
    mode: "approval",
    phase: "draft",
    end: null,
    choice: null,
    options: ["a", "b"].map((by) => ({ ...entry(by, 4).film, by, votes: 0, approved: true })),
  };
  it("shows the poll strip only during the voting window", () => {
    const end = new Date(1000).toISOString();
    expect(votingOpen({ ...poll, end }, 0)).toBe(false);
    expect(votingOpen({ ...poll, end, phase: "voting" }, 999)).toBe(true);
    expect(votingOpen({ ...poll, end, phase: "voting" }, 1000)).toBe(false);
    expect(votingOpen({ ...poll, end, phase: "ended" }, 999)).toBe(false);
  });
  it("restricts closed nominations to the organiser and limits open nominations", () => {
    expect(pollRules({ ...poll, mode: "open" }, "a", 0).canSuggest).toBe(true);
    expect(pollRules({ ...poll, mode: "closed" }, "b", 0).canSuggest).toBe(false);
    expect(pollRules({ ...poll, mode: "open" }, "b", 0).canSuggest).toBe(false);
    expect(pollRules({ ...poll, mode: "open" }, "c", 0).canSuggest).toBe(true);
  });
  it("requires at least two approved options and stops suggestions on start", () => {
    expect(pollRules(poll, "a", 0).canStart).toBe(true);
    expect(pollRules({ ...poll, options: poll.options.slice(1) }, "a", 0).canStart).toBe(false);
    expect(pollRules({ ...poll, phase: "voting" }, "c", 0).canSuggest).toBe(false);
  });
  it("closes at the deadline", () => {
    const p: Poll = { ...poll, phase: "voting", end: new Date(1000).toISOString() };
    expect(pollRules(p, "c", 999).canVote).toBe(true);
    expect(pollRules(p, "c", 1000).canVote).toBe(false);
  });
});
describe("TMDB details with fixtures", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("uses one film order across languages even if TMDB changes the Turkish results", async () => {
    vi.stubEnv("TMDB_API_KEY", "test");
    vi.stubGlobal("fetch", async (url: URL) => ({
      ok: true,
      json: async () => ({
        results:
          url.searchParams.get("language") === "tr-TR"
            ? [
                { id: 30, title: "Başka film" },
                { id: 20, title: "İkinci", poster_path: "/tr.jpg" },
                { id: 10, title: "Birinci", poster_path: "/tr.jpg" },
              ]
            : [
                { id: 27205, title: "Inception" },
                { id: 10, title: "First", poster_path: "/en.jpg" },
                { id: 20, title: "Second" },
                { id: 40, title: "Fourth" },
                { id: 50, title: "Excluded", adult: true },
                { id: 40, title: "Fourth" },
              ],
      }),
    }));
    const hits = await similarFilms(27205);
    expect(hits.map((f) => [f.ref, f.title, f.trTitle])).toEqual([
      ["tmdb-10", "First", "Birinci"],
      ["tmdb-20", "Second", "İkinci"],
      ["tmdb-40", "Fourth", "Fourth"],
    ]);
    expect(hits[0]?.posterUrl).toContain("/en.jpg");
    expect(hits[1]?.posterUrl).toBeNull();
  });
  it("uses the same available ranking for both languages if one request fails", async () => {
    vi.stubEnv("TMDB_API_KEY", "test");
    vi.stubGlobal("fetch", async (url: URL) => {
      if (url.searchParams.get("language") === "en-US") throw Error("offline");
      return { ok: true, json: async () => ({ results: [{ id: 3, title: "Örnek" }] }) };
    });
    expect(await similarFilms(27205)).toMatchObject([
      { ref: "tmdb-3", title: "Örnek", trTitle: "Örnek" },
    ]);
  });
  it("uses Turkish providers, a safe trailer, and excludes the current film", async () => {
    vi.stubEnv("TMDB_API_KEY", "test");
    vi.stubGlobal("fetch", async (url: URL) => ({
      ok: true,
      json: async () =>
        url.pathname.includes("collection")
          ? {
              parts: [
                { id: 8, title: "B", release_date: "2025-02-01" },
                { id: 4, title: "A", release_date: "2023-04-04" },
                { id: 12, title: "Undated" },
              ],
            }
          : {
              id: 4,
              title: "A",
              vote_average: 8,
              vote_count: 10,
              belongs_to_collection: { id: 2 },
              videos: {
                results: [
                  { site: "YouTube", type: "Trailer", key: "bad&x=12345" },
                  { site: "YouTube", type: "Trailer", key: "abcDEF12345" },
                ],
              },
              "watch/providers": {
                results: { TR: { flatrate: [{ provider_name: "Service", logo_path: "/a.jpg" }] } },
              },
            },
    }));
    const d = await extraDetails(4, "tr-TR");
    expect(d.providers[0]?.name).toBe("Service");
    expect(d.parts.map((f) => f.ref)).toEqual(["tmdb-8", "tmdb-12"]);
    expect(d.collectionOrder.map(({ ref, current }) => ({ ref, current }))).toEqual([
      { ref: "tmdb-4", current: true },
      { ref: "tmdb-8", current: false },
      { ref: "tmdb-12", current: false },
    ]);
    expect(d.clip).toBe("abcDEF12345");
    expect(d.score).toBe(8);
  });
  it("deduplicates an actor who directed the same film", async () => {
    vi.stubEnv("TMDB_API_KEY", "test");
    const film = { id: 1, title: "First" };
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({
        id: 7,
        name: "Person",
        movie_credits: { cast: [film], crew: [{ ...film, job: "Director" }] },
      }),
    }));
    const p = await artistDetails(7, "en-US");
    expect(p?.films).toHaveLength(1);
    expect(p?.films[0]?.director).toBe(true);
  });
});

import { filterLibrary, viewings, monthGrid, rotatePicks } from "@/lib/journal";
import { weeklyGrowth } from "@/lib/trending";
describe("Viewing diary", () => {
  it("filters before paging including Turkish spelling and keeps source order", () => {
    const rows = [entry("Işık", 4), entry("B", 5)];
    expect(filterLibrary(rows, "ışık", "Drama", "recent", 4, "2025")).toEqual([rows[0]]);
    expect(filterLibrary(rows, "", "", "score", 0, "")[0]).toBe(rows[1]);
    expect(rows[0]!.film.title).toBe("Işık");
  });
  it("counts repeated viewings on the correct days without changing the vault", () => {
    const rows = [entry("A", 5)];
    const events = viewings(rows, { A: ["2025-05-11", "2026-01-02"], B: ["2026-05-11"] });
    expect(wrapped(events, 2025)).toMatchObject({ count: 2, minutes: 190, unique: 1 });
    expect(wrapped(events, 2025).best).toHaveLength(1);
    expect(wrapped(events, 2025)).toMatchObject({ actors: [["B", 1]], directors: [["A", 1]] });
    expect(wrapped(events, 2025).monthly.reduce((a, b) => a + b, 0)).toBe(2);
    expect(wrapped(events, 2026).count).toBe(1);
    expect(rows).toHaveLength(1);
  });
  it("aligns a leap month with Monday first", () => {
    const days = monthGrid("2024-02");
    expect(days[3]).toBe("2024-02-01");
    expect(days.at(-1)).toBe("2024-02-29");
  });
  it("keeps hidden films out of rotating recommendations", () => {
    const items = ["a", "b", "c"].map((ref) => ({ ref }));
    expect(rotatePicks(items, ["a"], 1, 6)).toEqual([items[2], items[1]]);
    expect(rotatePicks(items, ["a", "b", "c"], 3, 6)).toEqual([]);
  });
  it("compares seven-day windows without merging films with identical titles", () => {
    const now = Date.now();
    const row = (film_id: string, age: number) => ({
      film_id,
      created_at: new Date(now - age * 86400000).toISOString(),
      films: { title: "A" },
    });
    expect(weeklyGrowth([row("a", 0), row("a", 7), row("b", 6), row("c", 15)], now)).toEqual([
      { id: "b", title: "A", delta: 1 },
    ]);
  });
});
it("matches all library aliases outside the first page with active filters", () => {
  const rows = [
    ...Array.from({ length: 35 }, (_, i) => entry(String(i), 3)),
    entry("Inception", 5),
  ];
  const names = new Map([["Inception", "Inception Başlangıç"]]);
  for (const q of ["baslangic", "Başlangıç", "inception"])
    expect(filterLibrary(rows, q, "Drama", "recent", 4, "2025", names)).toEqual([rows.at(-1)]);
});
it("uses watchlist entry times even on the same day", () => {
  const older = { ...entry("A", 5), addedAt: "2026-12-31T13:00:00Z" };
  const newer = { ...entry("Z", 2), addedAt: "2026-12-31T15:00:00Z" };
  expect(filterLibrary([older, newer], "", "", "recent", 0, "")).toEqual([newer, older]);
  expect(filterLibrary([newer, older], "", "", "old", 0, "")).toEqual([older, newer]);
});
