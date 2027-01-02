import { afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { AuthPage } from "@/components/auth-page";
import { updateProfile } from "@/lib/api";
const mock = vi.hoisted(() => ({ updateUser: vi.fn(), eq: vi.fn(), update: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { updateUser: mock.updateUser }, from: () => ({ update: mock.update }) },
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
