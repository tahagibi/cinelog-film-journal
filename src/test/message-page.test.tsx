import { it, vi, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { MessagePage } from "@/components/message-page";
vi.mock("@/components/messages", () => ({
  Messages: ({
    initial,
    onRoomChange,
  }: {
    initial: string;
    onRoomChange: (id: string) => void;
  }) => (
    <div>
      <p>{initial || "Inbox"}</p>
      {["one", "two", ""].map((id) => (
        <button key={id} onClick={() => onRoomChange(id)}>
          {id || "Back"}
        </button>
      ))}
    </div>
  ),
}));
afterEach(cleanup);
function start(url: string) {
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: "/feed",
    validateSearch: (s: Record<string, unknown>) => ({
      tab: String(s["tab"] ?? ""),
      room: String(s["room"] ?? ""),
    }),
    component: () => {
      const { tab, room } = route.useSearch();
      return tab === "messages" ? <MessagePage room={room} /> : <p>Feed</p>;
    },
  });
  const history = createMemoryHistory({ initialEntries: ["/feed", url] });
  const router = createRouter({ routeTree: root.addChildren([route]), history });
  render(<RouterProvider router={router} />);
  return history;
}
it("backs out of switched rooms to the inbox before returning to the feed", async () => {
  const history = start("/feed?tab=messages");
  await screen.findByText("Inbox");
  for (const id of ["one", "two"]) {
    fireEvent.click(screen.getByRole("button", { name: id }));
    await screen.findByText(id, { selector: "p" });
  }
  history.back();
  await screen.findByText("Inbox");
  history.back();
  await screen.findByText("Feed");
});
it("puts the inbox behind direct room links and uses it for the header arrow", async () => {
  const h = start("/feed?tab=messages&room=one");
  await waitFor(() => expect(h.location.state.cineLogInbox).toBe(true));
  await screen.findByText("one", { selector: "p" });
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await screen.findByText("Inbox");
  h.back();
  await screen.findByText("Feed");
});
