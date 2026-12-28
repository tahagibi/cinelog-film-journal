import { describe, expect, it } from "vitest";

import { recommend, weeklyPicks, recommendationWhy } from "@/lib/recommend";
import { rankTrending } from "@/lib/trending";

const film = (ref: string, genres: string[], directors: string[] = [], cast: string[] = []) => ({
  ref,
  genres,
  directors,
  cast,
});

describe("rule-based recommendations", () => {
  it("uses only films rated 4 stars or more", () => {
    const rated = [{ rating: 3.5, ...film("x", ["Horror"], ["Ana"], ["Bo"]) }];
    expect(recommend(rated, [film("a", ["Horror"], ["Ana"], ["Bo"])], new Set(), 6)).toEqual([]);
  });

  it("ranks a shared director and cast above a shared genre alone", () => {
    const rated = [{ rating: 5, ...film("x", ["Thriller"], ["Ilse Varga"], ["Dae Okonkwo"]) }];
    const out = recommend(
      rated,
      [
        film("genre-only", ["Thriller"]),
        film("director", ["Thriller"], ["Ilse Varga"], ["Dae Okonkwo"]),
      ],
      new Set(),
      6,
    );
    expect(out.map((o) => o.film.ref)).toEqual(["director", "genre-only"]);
    expect(out[0]!.match).toBeGreaterThan(out[1]!.match);
    expect(out[0]!.reason).toBe("Directed by Ilse Varga");
  });

  it("never recommends a film the member already watched or one with nothing in common", () => {
    const rated = [{ rating: 4, ...film("x", ["Drama"]) }];
    const out = recommend(
      rated,
      [film("seen", ["Drama"]), film("other", ["Western"])],
      new Set(["seen"]),
      6,
    );
    expect(out).toEqual([]);
  });
});

describe("trending reviews", () => {
  const now = new Date("2026-06-10T12:00:00Z");
  const base = { likeCount: 0, commentCount: 0, helpfulCount: 0, helpfulAvg: null };

  it("puts the newer of two equally liked reviews first and drops reviews nobody reacted to", () => {
    const out = rankTrending(
      [
        { id: "old", ...base, likeCount: 3, createdAt: "2026-06-03T12:00:00Z" },
        { id: "quiet", ...base, createdAt: "2026-06-10T11:00:00Z" },
        { id: "new", ...base, likeCount: 3, createdAt: "2026-06-09T12:00:00Z" },
      ],
      now,
      5,
    );
    expect(out.map((r) => r.id)).toEqual(["new", "old"]);
  });
});

describe("recommendation explanations", () => {
  const translate = (g: string) => (g === "Drama" ? "Dram" : g);
  it("keeps the real TMDB rank after skipping watched films", () => {
    const [pick] = weeklyPicks([{ ref: "a" }, { ref: "b" }, { ref: "c" }], new Set(["a"]), 1);
    expect(pick?.film.ref).toBe("b");
    expect(recommendationWhy({ ...pick, genres: ["Drama"] }, true, translate)).toBe(
      "TMDB haftalık trendlerinde 2. sırada · Dram",
    );
  });
  it("uses a favourite that actually shares the matching credit", () => {
    const [pick] = recommend(
      [
        { title: "Other", rating: 5, ...film("x", ["Drama"]) },
        { title: "Arrival", rating: 4, ...film("y", [], ["Denis Villeneuve"]) },
      ],
      [film("z", [], ["Denis Villeneuve"])],
      new Set(),
      1,
    );
    expect(recommendationWhy({ evidence: pick!.evidence }, false, translate)).toBe(
      "You liked Arrival. Shared director · Denis Villeneuve",
    );
  });
  it("does not claim trend status offline", () => {
    expect(recommendationWhy({ director: "Brad Bird", year: 2007 }, false, translate)).toBe(
      "Outside your watched films · Brad Bird · 2007",
    );
  });
});
