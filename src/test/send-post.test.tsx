import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { SendPost } from "@/components/send-post";
const { write, check } = vi.hoisted(() => ({
  write: vi.fn(async () => "room"),
  check: vi.fn(async () => true),
}));
vi.mock("@/lib/chat.functions", () => ({ changeChat: write, checkShare: check }));
vi.mock("@/lib/api", () => ({
  connections: async () => [],
  followingRecipients: async () => [
    { user_id: "two", username: "friend", display_name: "Friend", mutual: false },
    { user_id: "three", username: "mutual", display_name: "Mutual", mutual: true },
  ],
}));
vi.mock("@/components/journal", () => ({ More: () => null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/use-exclusions", () => ({ useExclusions: () => [] }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@/hooks/use-chat", () => ({
  useChat: () => ({
    tr: true,
    userId: "me",
    local: true,
    state: {
      data: {
        rooms: [
          {
            id: "chat",
            name: "Noor",
            peer: { id: "one", name: "Noor", username: "noor", photo: "/one.jpg" },
            state: "active",
          },
          { id: "group", name: "Club", state: "active", group: true },
          { id: "pending", name: "Denied", state: "request" },
        ],
      },
    },
  }),
}));
it("opens a three-column picker, checks access and sends a note with just the original reference", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const qc = new QueryClient();
  function type(input: HTMLInputElement, value: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  const wait = async (ms = 25) =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  try {
    act(() =>
      root.render(
        <QueryClientProvider client={qc}>
          <SendPost target="original" />
        </QueryClientProvider>,
      ),
    );
    await act(async () => el.querySelector("button")!.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector(".grid-cols-3")).toBeTruthy();
    expect(dialog.querySelector("img")?.src).toContain("/one.jpg");
    expect(dialog.textContent).toContain("noor");
    expect(dialog.textContent).not.toContain("Denied");
    await wait();
    expect(dialog.querySelector<HTMLButtonElement>('[title="Friend"]')?.disabled).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('[title="Mutual"]')?.disabled).toBe(false);
    expect(dialog.querySelector('[aria-label="Mesaj yaz"]')).toBeNull();
    act(() => dialog.querySelector<HTMLButtonElement>('[title="Noor"]')!.click());
    await wait();
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain("göremeyebilir");
    type(dialog.querySelector("input[type=search]")!, "Club");
    await wait(300);
    expect(dialog.querySelector('[title="Noor"]')).toBeNull();
    act(() => dialog.querySelector<HTMLButtonElement>('[title="Club"]')!.click());
    await wait();
    type(dialog.querySelector('[aria-label="Mesaj yaz"]')!, "İzleyelim");
    await act(async () => {
      dialog
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(write).toHaveBeenCalledTimes(2);
    for (const room of ["chat", "group"])
      expect(write).toHaveBeenCalledWith({
        data: { action: "message", room, body: "İzleyelim", target: "original" },
      });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    el.remove();
    qc.clear();
    vi.unstubAllGlobals();
  }
});
