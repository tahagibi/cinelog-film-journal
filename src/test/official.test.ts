import { expect, it, vi, beforeEach } from "vitest";
import { runOffice } from "@/lib/official.server";
import { OFFICIAL } from "@/lib/official";
const mock = vi.hoisted(() => ({
  download: vi.fn(),
  list: vi.fn(),
  move: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: { getBucket: async () => ({ data: { public: false } }), from: () => mock },
  },
}));
const rpc = vi.fn();
const db = { rpc } as unknown as Parameters<typeof runOffice>[0];
const publish = { op: "publish", pin: 3, body: "Yeni", comments: false, notify: true } as const;
beforeEach(() => {
  vi.resetAllMocks();
  mock.upload.mockResolvedValue({});
  mock.move.mockResolvedValue({});
});
it("rejects unauthorized publishing and removals before any storage operation", async () => {
  rpc.mockResolvedValue({ data: false });
  await expect(runOffice(db, publish)).rejects.toThrow();
  await expect(
    runOffice(db, { op: "change", restore: false, target: { kind: "post", ref: "x" } }),
  ).rejects.toThrow();
  expect(mock.upload).not.toHaveBeenCalled();
  expect(mock.move).not.toHaveBeenCalled();
});
it("binds the sender, closed replies, pin and notification to one post", async () => {
  rpc.mockResolvedValue({ data: true });
  await runOffice(db, publish);
  const [path, json] = mock.upload.mock.calls[0]!;
  expect(path.startsWith("posts/" + OFFICIAL + "_")).toBe(true);
  expect(JSON.parse(json)).toMatchObject({ audience: "closed", body: "Yeni" });
  expect(rpc).toHaveBeenCalledWith("cl_register_post", {
    post_in: path.slice(6),
    preview_in: "Yeni",
    days_in: 3,
    notify_in: true,
  });
});
it("rolls back an incomplete publish", async () => {
  rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ error: "error" });
  await expect(runOffice(db, publish)).rejects.toThrow();
  expect(mock.remove).toHaveBeenCalledWith([mock.upload.mock.calls[0]![0]]);
});
it("restores only the matching post within 30 days", async () => {
  rpc.mockResolvedValue({ data: true });
  const target = { kind: "post", ref: OFFICIAL + "_" + OFFICIAL } as const;
  const path = "posts/" + target.ref;
  await runOffice(db, { op: "change", target, restore: false });
  const archived = mock.move.mock.calls[0]![1];
  await expect(
    runOffice(db, { op: "change", target, restore: true, archive: archived + "x" }),
  ).rejects.toThrow();
  await expect(
    runOffice(db, { op: "change", target, restore: true, archive: "bin/1000000000000/" + path }),
  ).rejects.toThrow();
  await runOffice(db, { op: "change", target, restore: true, archive: archived });
  expect(mock.move).toHaveBeenLastCalledWith(archived, path);
});
it("only removes archived paths from the confirmed owner snapshot", async () => {
  const action = { op: "emptyTrash", version: "a".repeat(32) } as const;
  const live = "posts/" + OFFICIAL + "_" + OFFICIAL;
  const archived = "bin/1780000000000/" + live;
  rpc.mockResolvedValueOnce({ data: false });
  await expect(runOffice(db, action)).rejects.toThrow();
  rpc
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ data: { paths: [archived, live] } });
  await expect(runOffice(db, action)).rejects.toThrow();
  expect(mock.remove).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: { paths: [archived] } });
  mock.remove.mockResolvedValueOnce({ data: [{}] });
  await runOffice(db, action);
  expect(mock.remove).toHaveBeenCalledWith([archived]);
  expect(rpc).toHaveBeenCalledWith("cl_empty_trash", { expected_in: action.version });
});
it("skips only missing files while reading a catalog page", async () => {
  const action = { op: "list", mode: "all", term: "", offset: 0 } as const;
  const data = [{ path: "posts/gone" }, { path: null, body: "live" }];
  rpc.mockImplementation(async (name) => ({ data: name === "cl_is_owner" ? true : data }));
  mock.download
    .mockResolvedValueOnce({ error: { statusCode: "NoSuchKey" } })
    .mockResolvedValueOnce({ error: { message: "Permission denied" } });
  expect((await runOffice(db, action)).rows).toEqual([data[1]]);
  await expect(runOffice(db, action)).rejects.toThrow("Storage unavailable");
});
it("does not moderate nonexistent posts or replies and still reports storage failures", async () => {
  rpc.mockResolvedValue({ data: true });
  const target = { kind: "post", ref: OFFICIAL + "_" + OFFICIAL } as const;
  const change = { op: "change", restore: false, target } as const;
  mock.list.mockResolvedValue({ data: [] });
  await runOffice(db, { ...change, target: { ...target, reply: OFFICIAL } });
  expect(mock.move).not.toHaveBeenCalled();
  mock.move
    .mockResolvedValueOnce({ error: { message: "Object not found" } })
    .mockResolvedValueOnce({ error: { message: "Storage offline" } });
  await runOffice(db, change);
  await expect(runOffice(db, change)).rejects.toThrow("Move failed");
  expect(rpc.mock.calls.every(([name]) => name === "cl_is_owner")).toBe(true);
});
