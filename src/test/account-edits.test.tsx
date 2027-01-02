import { afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { AuthPage } from "@/components/auth-page";
import { updateProfile } from "@/lib/api";
const mock = vi.hoisted(() => ({
  signUp: vi.fn(),
  getClaims: vi.fn(),
  verify: vi.fn(),
  updateUser: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getClaims: mock.getClaims, signUp: mock.signUp, updateUser: mock.updateUser },
    from: () => ({ update: mock.update }),
  },
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useRouterState: () => "/feed",
  useRouteContext: () => ({ session: { user: { id: "one" } } }),
}));
vi.mock("@/components/poster", () => ({ Poster: () => null }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("keeps email changes pending until confirmation", async () => {
  mock.updateUser.mockResolvedValue({ error: null });
  const { container } = render(<AuthPage mode="account-email" />);
  fireEvent.change(container.querySelector('input[name="email"]')!, {
    target: { value: "new@example.invalid" },
  });
  fireEvent.submit(container.querySelector("form")!);
  await screen.findByText(/both inboxes/i);
  expect(mock.updateUser).toHaveBeenCalledWith(
    { email: "new@example.invalid" },
    expect.objectContaining({ emailRedirectTo: window.location.origin + "/" }),
  );
});
it("updates the current member and reports a username conflict", async () => {
  mock.update.mockReturnValue({ eq: mock.eq });
  const fields = { display_name: "Person", username: "demo_new", bio: "" };
  mock.eq
    .mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: { code: "23505" } });
  await updateProfile("one", fields);
  expect(mock.update).toHaveBeenCalledWith(fields);
  expect(mock.eq).toHaveBeenCalledWith("user_id", "one");
  await expect(updateProfile("one", fields)).rejects.toThrow("That username is taken.");
});

vi.mock("@/lib/password-check", () => ({ exposedPassword: async () => false }));
vi.mock("@/lib/password.functions", () => ({ passwordRange: vi.fn() }));
it("asks for email confirmation when registration returns no session", async () => {
  mock.signUp.mockResolvedValue({ data: { session: null }, error: null });
  const { container } = render(<AuthPage mode="register" />);
  const password = "Example-Test-27!";
  for (const [name, value] of Object.entries({
    email: "test@example.invalid",
    username: "Demo_New",
    password,
    repeat: password,
  })) {
    fireEvent.change(container.querySelector('input[name="' + name + '"]')!, { target: { value } });
  }
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByText(/Check your inbox to confirm/i)).toBeVisible();
  expect(mock.signUp).toHaveBeenCalledWith(
    expect.objectContaining({
      email: "test@example.invalid",
      options: expect.objectContaining({ data: { username: "demo_new" } }),
    }),
  );
});

vi.mock("@/lib/account.functions", () => ({ verifyCurrentPassword: mock.verify }));
it.each(["password", "recovery", "otp"])(
  "keeps password and reset forms distinct for %s",
  async (method) => {
    window.history.replaceState(null, "", method === "otp" ? "/password?recovery=1" : "/password");
    try {
      mock.getClaims.mockResolvedValue({ data: { claims: { amr: [{ method }] } } });
      mock.updateUser.mockResolvedValue({ error: null });
      mock.verify.mockResolvedValue(false);
      const { container } = render(<AuthPage mode="password" />);
      const change = (name: string, value: string) =>
        fireEvent.change(container.querySelector('input[name="' + name + '"]')!, {
          target: { value },
        });
      const pass = "Fresh-fixture-2027";
      if (method === "password") change("current", "old-fixture");
      else await waitFor(() => expect(container.querySelector('[name="current"]')).toBeNull());
      change("password", pass);
      change("repeat", pass);
      fireEvent.submit(container.querySelector("form")!);
      if (method === "password") {
        expect(await screen.findByText(/Could not verify/i)).toBeVisible();
        expect(mock.updateUser).not.toHaveBeenCalled();
        mock.verify.mockResolvedValue(true);
        fireEvent.submit(container.querySelector("form")!);
      } else expect(mock.verify).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(mock.updateUser).toHaveBeenCalledWith(
          method === "password"
            ? { password: pass, current_password: "old-fixture" }
            : { password: pass },
          expect.anything(),
        ),
      );
    } finally {
      window.history.replaceState(null, "", "/");
    }
  },
);
