import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { manageAccount } from "@/lib/account.server";
const mocks = vi.hoisted(() => ({
  admin: { getUserById: vi.fn(), signOut: vi.fn(), deleteUser: vi.fn() },
  rpc: vi.fn(),
  request: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { auth: { admin: mocks.admin }, rpc: mocks.rpc },
}));
const deletion = { action: "delete" as const, password: "test-only", confirmation: "SİL" };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.request);
  mocks.admin.getUserById.mockResolvedValue({
    data: { user: { id: "self", email: "synthetic@example.test" } },
  });
  mocks.admin.signOut.mockResolvedValue({});
  mocks.request.mockImplementation(async () =>
    Response.json({ user: { id: "self" }, access_token: "temporary" }),
  );
  mocks.admin.deleteUser.mockResolvedValue({});
  mocks.rpc.mockResolvedValue({ data: [] });
});
afterEach(() => vi.unstubAllGlobals());
it("does not delete without explicit confirmation", async () => {
  expect(await manageAccount("self", { ...deletion, confirmation: "" })).toBe("failed");
  expect(mocks.admin.deleteUser).not.toHaveBeenCalled();
});
it("rejects incorrect passwords and mismatched accounts", async () => {
  mocks.request
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ user: { id: "other" }, access_token: "temporary" }));
  expect(await manageAccount("self", deletion)).toBe("invalid");
  expect(await manageAccount("self", deletion)).toBe("failed");
  expect(mocks.admin.deleteUser).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it.each(["pause", "resume"] as const)("applies %s to the verified account only", async (action) => {
  expect(await manageAccount("self", { ...deletion, action })).toBe("ok");
  expect(mocks.rpc).toHaveBeenCalledWith("cl_account_pause", {
    member_in: "self",
    paused_in: action === "pause",
  });
  expect(mocks.admin.signOut).toHaveBeenCalledWith(
    "temporary",
    action === "pause" ? "global" : "local",
  );
});
it("queues cleanup only after the account deletion succeeds", async () => {
  mocks.admin.deleteUser.mockResolvedValueOnce({ error: true });
  expect(await manageAccount("self", deletion)).toBe("failed");
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(await manageAccount("self", deletion)).toBe("ok");
  expect(mocks.admin.deleteUser).toHaveBeenCalledWith("self");
  expect(mocks.rpc).toHaveBeenCalledWith("cl_cleanup_batch");
});
