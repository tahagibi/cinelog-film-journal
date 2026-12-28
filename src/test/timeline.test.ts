import { expect, it } from "vitest";
import { mergeTimeline, type Entry } from "@/lib/timeline";
import { restore } from "@/lib/backup";
const entry = (target: string, day: number, actor?: string) =>
  ({
    target,
    created: "2026-12-" + day,
    actor: actor ? { id: actor } : undefined,
    review: { userId: target },
    post: null,
  }) as Entry;
it("merges chronological pages without duplicate reposts or premature older results", () => {
  const pages = [
    { rows: [entry("a", 21), entry("b", 19), entry("c", 17)], more: true },
    { rows: [entry("b", 23, "user"), entry("d", 20)], more: true },
  ];
  const { rows, next } = mergeTimeline(pages, [], []);
  expect(rows.map((r) => r.target)).toEqual(["b", "a", "d"]);
  expect(next).toBe(1);
  pages[1]!.more = false;
  expect(mergeTimeline(pages, ["user"], ["c"]).rows.map((r) => r.target)).toEqual(["a", "d", "b"]);
});
it("advances a filtered empty source before showing older pages", () => {
  expect(
    mergeTimeline(
      [
        { rows: [entry("c", 19)], more: false },
        { rows: [], more: true },
      ],
      [],
      [],
    ),
  ).toEqual({ rows: [], next: 1 });
});
it("validates backups and refuses another account or a fourth pin", () => {
  const data = {
    version: 1,
    userId: "a",
    pins: ["a"],
    lists: [],
    saved: [],
    favorites: [],
    goals: { "2026": 12 },
    rewatches: {},
  };
  expect(restore(data, "a").pins).toEqual(["a"]);
  expect(() => restore(data, "b")).toThrow();
  expect(() => restore({ ...data, pins: ["a", "b", "c", "d"] }, "a")).toThrow();
});
