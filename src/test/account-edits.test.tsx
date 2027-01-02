import { afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { AuthPage } from "@/components/auth-page";
import { updateProfile } from "@/lib/api";
const mock = vi.hoisted(() => ({
  signUp: vi.fn(),
  updateUser: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signUp: mock.signUp, updateUser: mock.updateUser },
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
