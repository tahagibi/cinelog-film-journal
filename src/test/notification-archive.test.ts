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

import { vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readHistory, writeHistory } from "@/lib/history-sync";
it("transfers references between devices and rehydrates names without exporting photos or requests", async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ error: null });
  const db = {
    rpc,
    from: () => ({
      select: () => ({
        in: () => ({ data: [{ user_id: "x", username: "current", display_name: "New" }] }),
      }),
    }),
  } as unknown as SupabaseClient;
  const blank = await readHistory(db, emptyArchive);
  await writeHistory(
    db,
    {
      items: [
        { ...event, read: true },
        { ...event, id: "request", kind: "request", read: false },
      ],
      removed: ["gone"],
    },
    blank,
  );
  const batch = rpc.mock.calls[1]![1].batch;
  expect(batch).toEqual([
    { id: "gone", removed: true },
    { ...event, actor: "x", seen: true },
  ]);
  rpc.mockResolvedValueOnce({ data: batch });
  const copy = await readHistory(db, emptyArchive);
  const recovered = mergeArchive(emptyArchive, {
    incoming: copy.incoming,
    legacy: [],
    remote: copy,
  });
  expect(recovered.removed).toEqual(["gone"]);
  expect(recovered.items[0]).toMatchObject({
    actor: { username: "current", photo: null },
    read: true,
  });
  await writeHistory(db, recovered, copy);
  expect(rpc).toHaveBeenCalledTimes(3);
});
it("paginates beyond 500 and does not re-upload tombstones", async () => {
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({
      data: Array.from({ length: 500 }, (_, i) => ({
        cursor_id: i + 1,
        id: String(i),
        removed: true,
      })),
    })
    .mockResolvedValueOnce({ data: [{ cursor_id: 501, id: "last", removed: true }] });
  const db = { rpc } as unknown as SupabaseClient;
  const history = await readHistory(db, emptyArchive);
  expect(history.removed).toHaveLength(501);
  expect(rpc).toHaveBeenLastCalledWith("cl_history_page", { after_seq: 500 });
  await writeHistory(db, { items: [{ ...event, read: false }], removed: [] }, history);
  expect(rpc).toHaveBeenCalledTimes(2);
});
it("clears only the deleted account and ignores delayed writes", async () => {
  const { clearNotificationArchive } = await import("@/lib/notification-archive");
  await archiveFor("deleted", change);
  await archiveFor("kept", change);
  await clearNotificationArchive("deleted");
  await archiveFor("deleted", change);
  expect(localStorage.getItem("cinelog-alerts:deleted")).toBeNull();
  expect((await archiveFor("kept")).items).toHaveLength(1);
});
