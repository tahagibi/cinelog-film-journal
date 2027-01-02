import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AccountSessions } from "@/components/account-sessions";
import { listMySessions, signOutEverywhere, verifyOpenSession } from "@/lib/account-sessions";
const api = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { getSession: vi.fn(), getUser: vi.fn(), signOut: vi.fn() },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: api }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
const row = {
  platform: "Android",
  browser: "Chrome",
  is_current: true,
  started: "2027-01-01T12:00:00Z",
  refreshed: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  api.rpc.mockResolvedValue({ data: [row, { ...row, is_current: false, platform: "Windows" }] });
  api.auth.getUser.mockResolvedValue({ data: { user: { id: "me" } } });
  api.auth.getSession.mockResolvedValue({ data: { session: { access_token: "test" } } });
  api.auth.signOut.mockResolvedValue({ error: null });
});
afterEach(cleanup);
function mount() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AccountSessions userId="me" />
    </QueryClientProvider>,
  );
}
it("lists only server-selected sessions and removes unexpected fields", async () => {
  api.rpc.mockResolvedValue({ data: [{ ...row, ip: "test", token: "test" }] });
  expect(await listMySessions()).toEqual([row]);
  expect(api.rpc.mock.calls).toEqual([["cl_my_sessions"]]);
});
it("rejects missing current session or ambiguous response", async () => {
  for (const data of [[], [row, row], [{ ...row, started: "invalid" }]]) {
    api.rpc.mockResolvedValue({ data });
    await expect(listMySessions()).rejects.toThrow();
  }
});
it("shows current marker once, refreshes and allows cancelling global logout", async () => {
  mount();
  expect(await screen.findByText("Bu oturum")).toBeVisible();
  expect(screen.getByText("Chrome · Windows")).toBeVisible();
  fireEvent.click(screen.getByLabelText("Oturumları yenile"));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByText("Tüm cihazlardan çıkış yap"));
  fireEvent.click(screen.getByText("Vazgeç"));
  expect(api.auth.signOut).not.toHaveBeenCalled();
});
it("requires confirmation before global signout and reports errors", async () => {
  api.auth.signOut.mockResolvedValue({ error: { message: "offline" } });
  mount();
  await screen.findByText("Bu oturum");
  fireEvent.click(screen.getByText("Tüm cihazlardan çıkış yap"));
  expect(api.auth.signOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Tümünden çık"));
  expect(await screen.findByRole("alert")).toHaveTextContent("doğrulanamadı");
  expect(api.auth.signOut.mock.calls).toEqual([[{ scope: "global" }]]);
});
it("does not log out a different account after an account switch", async () => {
  await expect(signOutEverywhere("different")).rejects.toThrow();
  expect(api.auth.signOut).not.toHaveBeenCalled();
  await signOutEverywhere("me");
  expect(api.auth.signOut).toHaveBeenCalledWith({ scope: "global" });
});
it("ignores transient errors, removes only a confirmed revoked session", async () => {
  api.auth.getUser.mockResolvedValueOnce({ error: { code: "network_error" } });
  await verifyOpenSession();
  expect(api.auth.signOut).not.toHaveBeenCalled();
  api.auth.getUser.mockResolvedValue({ error: { code: "session_not_found" } });
  await verifyOpenSession();
  expect(api.auth.signOut.mock.calls).toEqual([[{ scope: "local" }]]);
});
it("preserves a new login if an old check returns late", async () => {
  api.auth.getUser.mockResolvedValue({ error: { code: "session_not_found" } });
  api.auth.getSession.mockResolvedValueOnce({ data: { session: { access_token: "old" } } });
  await verifyOpenSession();
  expect(api.auth.signOut).not.toHaveBeenCalled();
});
