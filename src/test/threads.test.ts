import { it, expect } from "vitest";
import { threadRows, replyLink } from "../lib/threads";
const a = { id: "10000000-0000-0000-0000-000000000001", body: "hello" };
const b = { id: "10000000-0000-0000-0000-000000000002", body: replyLink(a.id) + "hey" };
it("threads across pages without treating mentions as replies", () => {
  const items = threadRows([
    a,
    { id: "other", body: "@a hello" },
    b,
    { id: "c", body: replyLink(b.id) + "hi" },
    b,
  ]);
  expect(items.map((r) => [r.body, r.depth])).toEqual([
    ["hello", 0],
    ["hey", 1],
    ["hi", 2],
    ["@a hello", 0],
  ]);
});
it("preserves orphaned replies after deletion", () =>
  expect(threadRows([b])[0]).toMatchObject({ depth: 0, body: "hey" }));
