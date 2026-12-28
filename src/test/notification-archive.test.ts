import { expect, it } from "vitest";
import { archiveFor, mergeArchive, emptyArchive } from "@/lib/notification-archive";

const event = {
  id: "1",
  actor: { id: "x", name: "member", username: "member", photo: null },
  kind: "like" as const,
  created: "2026-02-01",
  post: null,
  review: "r",
};
const change = { incoming: [event], legacy: [] };
it("retains older events, deduplicates polls and migrates read flags", () => {
  const first = mergeArchive(emptyArchive, { ...change, legacy: ["1"] });
  const next = mergeArchive(first, {
    incoming: [event, { ...event, id: "2", created: "2026-03-01" }],
    legacy: [],
  });
  expect(next.items.map((n) => [n.id, n.read])).toEqual([
    ["2", false],
    ["1", true],
  ]);
  expect(mergeArchive(next, change).items).toEqual(next.items);
});
it("persists read and removed status by account across refreshes", async () => {
  await archiveFor("a", change);
  await archiveFor("a", { read: ["1"] });
  expect((await archiveFor("a")).items[0]?.read).toBe(true);
  await archiveFor("a", { remove: "1" });
  expect((await archiveFor("a", change)).items).toHaveLength(0);
  expect((await archiveFor("b", change)).items[0]?.read).toBe(false);
});
it("merges remote receipts into old and incoming notifications without restoring removed items", () => {
  const first = mergeArchive(emptyArchive, change);
  const next = mergeArchive(first, {
    incoming: [{ ...event, id: "2" }],
    legacy: [],
    remote: { read: ["1"], removed: ["2"] },
  });
  expect(next.items.map((i) => [i.id, i.read])).toEqual([["1", true]]);
  expect(next.removed).toEqual(["2"]);
});
