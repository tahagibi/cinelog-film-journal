import { it, expect } from "vitest";
import { visibleThreads } from "@/lib/threads";
it("sorts roots and collapses only the selected reply branch", () => {
  const rows = [0, 1, 2, 1, 0, 1].map((depth, i) => ({ depth, id: String(i) }));
  expect(visibleThreads(rows, ["1"], true).map((r) => r.id)).toEqual(["4", "5", "0", "1", "3"]);
  expect(visibleThreads(rows, ["0"], false).map((r) => r.id)).toEqual(["0", "4", "5"]);
});
