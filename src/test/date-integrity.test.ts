import { it, expect, vi } from "vitest";
import { restore } from "@/lib/backup";
import { viewings, wrapped } from "@/lib/journal";
import { mergeViewings } from "@/lib/film-csv";
import { watchedHistory, type VaultEntry } from "@/lib/api";
import { dateKey } from "@/lib/display-date";
import { replaceDates } from "@/lib/viewing-dates";
import type { Preferences } from "@/hooks/use-library";
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return this;
        },
        range() {
          return {
            data: [
              {
                film: { source: "tmdb", source_id: "10", id: "film" },
                watchlist_added_at: "2025-01-01T21:20:00+00:00",
              },
            ],
          };
        },
      };
    },
  },
}));
const entry = {
  film: { ref: "one", genres: [], cast: [], directors: [] },
  watchedOn: "2024-02-29",
  rating: 4,
} as unknown as VaultEntry;
it("uses local calendar days for watchlist instants", async () =>
  expect((await watchedHistory("demo", true))[0]?.watchedOn).toBe(
    dateKey(new Date("2025-01-01T21:20:00Z")),
  ));
it.each(["2023-02-29", "2025-13-01", "2024-02-31", "9999-01-01"])("rejects %s in backups", (day) =>
  expect(() =>
    restore(
      {
        version: 1,
        userId: "demo",
        lists: [],
        favorites: [],
        saved: [],
        pins: [],
        goals: {},
        rewatches: { one: [day] },
      },
      "demo",
    ),
  ).toThrow(),
);
it("keeps monthly and annual counts consistent after re-adding a film", () => {
  const rows = viewings([entry], { one: ["2024-01-10", "2024-03-01", "2024-13-02"] });
  const summary = wrapped([...rows, { ...entry, watchedOn: "2024-02-30" }], 2024);
  expect(summary.count).toBe(2);
  expect(summary.monthly.reduce((a, b) => a + b, 0)).toBe(2);
});
it("removes and restores only the affected film's dates", () => {
  const p = { rewatches: { one: ["2024-02-29"], two: ["2020-03-12"] } } as unknown as Preferences;
  const patch = replaceDates("one")(p);
  expect(patch.rewatches).toEqual({ two: p.rewatches["two"] });
  expect(replaceDates("one", p.rewatches["one"])({ ...p, ...patch })).toEqual(p);
});
it("merges older screenings and preserves repeated showings on one day without duplication", () => {
  expect(mergeViewings("2024-03-01", [], "2024-02-29")).toEqual({
    first: "2024-02-29",
    extra: ["2024-03-01"],
  });
  expect(mergeViewings("2024-02-29", [], "2024-02-29", 2)?.extra).toEqual(["2024-02-29"]);
  expect(mergeViewings("2024-02-29", ["2024-02-29"], "2024-02-29", 2)).toBeNull();
});
