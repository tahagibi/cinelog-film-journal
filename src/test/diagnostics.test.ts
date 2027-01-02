import { expect, it, vi } from "vitest";
import { roundTrip } from "@/lib/probes.server";
import { sweep, readUnlinked } from "@/lib/unlinked.server";
import type { SupabaseClient } from "@supabase/supabase-js";
const post = "a".repeat(36) + "_" + "b".repeat(36);
const item = {
  path: "actions/" + post + "/like_1",
  created_on: "2020-01-01",
  eligible_after: "2020-01-08",
  object_id: "fixture",
};
function fixture() {
  const remove = vi.fn(async () => ({ data: [{}] }));
  const rpc = vi.fn(async (name: string) =>
    name === "cl_unlinked_info" ? { data: [item] } : { data: [] },
  );
  const db = { rpc, storage: { from: () => ({ remove }) } } as unknown as SupabaseClient;
  return { remove, db, rpc };
}
it("omits paths and identities from visible preview rows", async () => {
  const { db } = fixture();
  const rows = await readUnlinked(db, "admin");
  expect(rows.items).toEqual([
    { created: item.created_on, eligible: item.eligible_after, kind: "like", group: 1 },
  ]);
});
it("waits for the grace period", async () => {
  const { db, rpc, remove } = fixture();
  rpc.mockResolvedValueOnce({ data: [{ ...item, eligible_after: "2099-12-01" }] });
  await sweep(db, "admin");
  expect(remove).not.toHaveBeenCalled();
});
it("stops when an item is restored between preview and cleanup", async () => {
  const { db, rpc, remove } = fixture();
  rpc
    .mockResolvedValueOnce({ data: [item] })
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValueOnce({ data: [] });
  await sweep(db, "admin");
  expect(remove).not.toHaveBeenCalled();
});
it("logs both sides of an eligible cleanup", async () => {
  const { db, rpc, remove } = fixture();
  await sweep(db, "admin");
  expect(remove).toHaveBeenCalledWith([item.path]);
  expect(rpc).toHaveBeenCalledWith(
    "cl_admin_log",
    expect.objectContaining({ op_in: "clean_actions" }),
  );
});
it("keeps unrelated parent actions out of bin cleanup", async () => {
  const { db, remove } = fixture();
  await sweep(db, "admin", new Set(["different"]));
  expect(remove).not.toHaveBeenCalled();
});
it.each(["ok", "mismatch", "read", "cleanup"])(
  "protects storage round trips during %s",
  async (mode) => {
    let stored: Uint8Array = new Uint8Array();
    const bucket = {
      upload: vi.fn(async (_key: string, bytes: Uint8Array) => {
        stored = bytes;
        return {};
      }),
      download: async () => ({
        error: mode === "read",
        data: { arrayBuffer: async () => (mode === "mismatch" ? new Uint8Array() : stored) },
      }),
      remove: vi.fn(async () => ({ data: mode === "cleanup" ? [] : [{}] })),
    };
    const db = { storage: { from: () => bucket } } as unknown as SupabaseClient;
    const result = roundTrip(db, "test", true);
    if (mode === "read" || mode === "cleanup") await expect(result).rejects.toThrow();
    else expect(await result).toBe(mode === "ok");
    const key = bucket.upload.mock.calls[0]![0];
    expect(key).toMatch(/^diagnostics\//);
    expect(bucket.remove).toHaveBeenCalledWith([key]);
  },
);
