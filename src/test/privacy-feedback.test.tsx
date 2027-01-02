import { afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { FeedbackBox } from "@/components/community-tools";
import { community } from "@/lib/community";
import { PrivacyLink } from "@/components/privacy-link";
vi.mock("@/lib/community", () => ({ community: vi.fn().mockResolvedValue(true) }));
vi.mock("@/hooks/use-owner", () => ({ useOwner: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("routes a KVKK support question to the existing private feedback channel", async () => {
  render(<FeedbackBox />);
  fireEvent.click(screen.getByRole("button", { name: "KVKK" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "My account data" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() =>
    expect(community).toHaveBeenCalledWith("cl_feedback", {
      category_in: "feedback",
      body_in: "[KVKK] My account data",
    }),
  );
});
it("keeps long feedback intact when switching categories", () => {
  render(<FeedbackBox />);
  const field = screen.getByRole("textbox") as HTMLTextAreaElement;
  fireEvent.change(field, { target: { value: "x".repeat(2000) } });
  fireEvent.click(screen.getByRole("button", { name: "KVKK" }));
  expect(field.value.length).toBe(2000);
  expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
});
it("opens notices without navigating away from drafts", () => {
  const { container } = render(
    <>
      {(
        [
          "post",
          "review",
          "profile",
          "message",
          "feedback",
          "report",
          "account",
          "data",
          "menu",
        ] as const
      ).map((area) => (
        <PrivacyLink key={area} area={area} />
      ))}
    </>,
  );
  expect(container.querySelectorAll('a[target="_blank"][rel~="noopener"]')).toHaveLength(10);
});
