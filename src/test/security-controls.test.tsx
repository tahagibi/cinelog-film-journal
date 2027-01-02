import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, cleanup, screen, render } from "@testing-library/react";
import { FactorGate } from "@/components/security-controls";
import { factorExpiry, recentLogins, strength } from "@/lib/security";
const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  mfa: {
    getAuthenticatorAssuranceLevel: vi.fn(),
    listFactors: vi.fn(),
    challengeAndVerify: vi.fn(),
  },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
const now = Math.floor(Date.now() / 1000);
const day = 86400;
function open(level: string, next: string, age: number) {
  auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
    data: {
      currentLevel: level,
      nextLevel: next,
      currentAuthenticationMethods: [{ method: "totp", timestamp: now - age * day }],
    },
  });
  render(
    <FactorGate>
      <p>private area</p>
    </FactorGate>,
  );
}
beforeEach(() => {
  auth.getSession.mockResolvedValue({ data: { session: { access_token: "fixture" } } });
  auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "factor" }] } });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("keeps optional MFA off for ordinary accounts", async () => {
  open("aal1", "aal1", 100);
  expect(await screen.findByText("private area")).toBeVisible();
  expect(auth.mfa.listFactors).not.toHaveBeenCalled();
});
it.each([0, 1, 89])("retains an elevated session for day %i", async (age) => {
  open("aal2", "aal2", age);
  expect(await screen.findByText("private area")).toBeVisible();
});
it.each([90, 91, 150])("asks for a new code at %i days", async (age) => {
  open("aal2", "aal2", age);
  expect(await screen.findByText("Doğrula")).toBeVisible();
  expect(screen.queryByText("private area")).toBeNull();
});
it("requires a code after a new password sign-in and keeps content closed on error", async () => {
  auth.mfa.challengeAndVerify.mockResolvedValue({ error: true });
  open("aal1", "aal2", 0);
  const field = await screen.findByLabelText(/6 haneli/);
  fireEvent.change(field, { target: { value: "123456" } });
  fireEvent.submit(field.closest("form")!);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("private area")).toBeNull();
});
it("ignores token refreshes and unrelated password timestamps", () => {
  expect(
    factorExpiry([
      { method: "password", timestamp: now },
      { method: "mfa/totp", timestamp: now - day },
    ]),
  ).toBe((now + 89 * day) * 1000);
  expect(factorExpiry([])).toBe(0);
});
it("only reports new other sessions", () => {
  const row = {
    browser: "B",
    platform: "P",
    started: new Date(now * 1000).toISOString(),
    is_current: false,
  };
  expect(
    recentLogins(
      [
        row,
        { ...row, is_current: true },
        { ...row, started: null },
        { ...row, started: "2020-01-01" },
      ],
      now * 1000 - 1000,
    ),
  ).toEqual([row]);
});
it("does not score short or repeated inputs as strong", () => {
  expect(strength("tiny")).toBe(0);
  expect(strength("A".repeat(20))).toBe(1);
  expect(strength("Sinema-test-2027")).toBe(3);
});
it("does not inherit deployment credentials or permit external fetches in isolated mode", () => {
  if (process.env["CINELOG_ISOLATED"] !== "1") return;
  expect(process.env["SUPABASE_SERVICE_ROLE_KEY"]).toBeUndefined();
  expect(process.env["TMDB_API_KEY"]).toBeUndefined();
  expect(() => fetch("https://example.invalid")).toThrow("External requests");
});
