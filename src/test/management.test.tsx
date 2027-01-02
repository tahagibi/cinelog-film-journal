import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { manage } from "@/lib/management.server";
import { ManagementReport } from "@/components/management-report";
import { OFFICIAL } from "@/lib/official";
const m = vi.hoisted(() => ({
  owner: vi.fn(),
  remove: vi.fn(),
  log: vi.fn(),
  verify: vi.fn(),
  deleteUser: vi.fn(),
  run: vi.fn(),
  single: vi.fn(),
  getUserById: vi.fn(),
}));
vi.mock("@/lib/management.functions", () => ({ management: m.run }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/moderation", () => ({ Confirm: () => null }));
vi.mock("@/lib/chat-storage.server", () => ({ ready: async () => true }));
vi.mock("@/lib/account.server", () => ({ cleanup: async () => {}, verifyOperator: m.verify }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: m.log,
    auth: { admin: { deleteUser: m.deleteUser, getUserById: m.getUserById } },
    storage: { from: () => ({ remove: m.remove }) },
    from: () => ({ select: () => ({ eq: () => ({ single: m.single }) }) }),
  },
}));
const db = { rpc: m.owner } as unknown as Parameters<typeof manage>[0];
const input = {
  op: "delete",
  target: "member",
  password: "example",
  confirmation: "@qa",
  reason: "test reason",
} as const;
beforeEach(() => {
  vi.resetAllMocks();
  m.owner.mockResolvedValue({ data: true });
  m.single.mockResolvedValue({ data: { username: "qa" } });
  m.log.mockResolvedValue({ data: [] });
  m.verify.mockResolvedValue("ok");
  m.deleteUser.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});
it("rejects non-owners, self, protected accounts, stale names and failed verification", async () => {
  m.owner.mockResolvedValueOnce({ data: false });
  await expect(manage(db, "me", input)).rejects.toThrow();
  for (const target of ["me", OFFICIAL])
    await expect(manage(db, "me", { ...input, target })).rejects.toThrow();
  await expect(manage(db, "me", { ...input, confirmation: "@other" })).rejects.toThrow();
  m.verify.mockResolvedValueOnce("invalid");
  await expect(manage(db, "me", input)).rejects.toThrow();
  expect(m.deleteUser).not.toHaveBeenCalled();
  expect(m.log).not.toHaveBeenCalled();
});
it("requires an audit entry before deletion and records the result without the password", async () => {
  m.log.mockResolvedValueOnce({ error: true });
  await expect(manage(db, "me", input)).rejects.toThrow();
  expect(m.deleteUser).not.toHaveBeenCalled();
  await manage(db, "me", input);
  expect(m.deleteUser).toHaveBeenCalledWith("member");
  expect(m.log.mock.calls.at(-1)?.[1]).toEqual({
    actor_in: "me",
    op_in: "deleted",
    target_in: "member",
    reason_in: input.reason,
  });
});
it("rejects changed previews and paths outside detached actions", async () => {
  vi.stubEnv("TMDB_API_KEY", "");
  m.getUserById.mockResolvedValue({ data: { user: { id: "me" } } });
  const path = "actions/" + OFFICIAL + "_" + OFFICIAL + "/like_" + OFFICIAL;
  m.log.mockImplementation(async (name) =>
    name === "cl_unlinked_info"
      ? {
          data: [
            { path, object_id: "fixture", created_on: "2026-12-30", eligible_after: "2099-02-01" },
          ],
        }
      : { data: null },
  );
  const preview = await manage(db, "me", { op: "health" });
  const cmd = { op: "cleanup", version: preview.health!.version! } as const;
  m.log.mockResolvedValueOnce({ data: [] });
  await expect(manage(db, "me", cmd)).rejects.toThrow();
  m.log.mockResolvedValueOnce({ data: [{ path: "posts/live" }] });
  await expect(manage(db, "me", cmd)).rejects.toThrow();
  expect(m.remove).not.toHaveBeenCalled();
  m.log.mockResolvedValueOnce({
    data: [{ path, object_id: "fixture", created_on: "2026-12-30", eligible_after: "2099-02-01" }],
  });
  m.remove.mockResolvedValue({ data: [{}] });
  await manage(db, "me", cmd);
  expect(m.remove).toHaveBeenCalledWith([path]);
});
it("loads the four reports on demand and handles untracked periods", async () => {
  m.run.mockResolvedValue({
    since: "2027-01-01",
    series: [{ day: "2026-12-01", active: null, joined: 4 }],
    watched: [{ title: "Film Q", year: 2026, total: 3 }],
    favorites: [],
    audit: [{ operation: "deleted", reason: "reason Q", at_time: "2027-01-01" }],
    health: {
      queued: 0,
      checked: "2027-01-01",
      checks: [{ id: "tmdb", status: "failed", ms: 12 }],
      detached: 0,
      version: null,
      usage: null,
      history: null,
      deployment: { host: "Vercel", commit: null, environment: "production" },
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ManagementReport id="me" />
    </QueryClientProvider>,
  );
  expect(m.run).not.toHaveBeenCalled();
  for (const [button, label] of [
    ["Üye grafikleri", "Aktif üyeler"],
    ["Haftalık", "Yeni kayıtlar"],
    ["Aylık", "Aktif üyeler"],
    ["Film sıralaması", /Film Q/],
    ["İşlem geçmişi", "reason Q"],
    ["Sistem sağlığı", "Servis kontrolleri"],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(await screen.findByText(label)).toBeVisible();
  }
  expect(m.run).toHaveBeenCalledWith({ data: { op: "growth", step: "month" } });
});
