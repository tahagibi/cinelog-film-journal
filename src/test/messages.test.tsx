import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Messages } from "@/components/messages";

const chat = vi.hoisted(() => {
  const room = {
    id: "chat",
    state: "waiting",
    name: "Member",
    group: false,
    unread: 0,
    muted: false,
    messages: [] as object[],
  };
  return {
    room,
    write: vi.fn(async () => {
      room.messages = [
        {
          id: "m",
          author: { id: "me", username: "me" },
          body: "Selam",
          created: new Date().toISOString(),
          reactions: [],
        },
      ];
      return room.id;
    }),
  };
});
vi.mock("@/hooks/use-social", () => ({
  useSocial: () => ({ userId: "me", tr: true, state: { error: new Error("unavailable") } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@/lib/api", () => ({ searchProfiles: vi.fn() }));
vi.mock("@/lib/social", () => ({ pollRules: vi.fn() }));
vi.mock("@/components/posts", () => ({
  FilmPicker: () => <button>Film</button>,
  Photo: () => <button>Fotoğraf</button>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat.functions", () => ({
  inboxChat: async () => ({ rooms: [{ ...chat.room, messages: [] }], next: null }),
  readChat: async () => ({ ...chat.room }),
  chatPhoto: vi.fn(),
  changeChat: chat.write,
}));
it("opens the requested conversation and hides the composer after the first request", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  const root = createRoot(el);
  const qc = new QueryClient();
  async function flush() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={qc}>
          <Messages initial="chat" />
        </QueryClientProvider>,
      ),
    );
    await flush();
    await flush();
    const input = el.querySelector<HTMLInputElement>('input[placeholder="Mesaj yaz"]')!;
    expect(input).toBeTruthy();
    expect(el.textContent).not.toContain("Fotoğraf");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "Selam",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      el.querySelector("form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(chat.write).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "message", room: "chat", body: "Selam" }),
    });
    expect(el.textContent).toContain("İstek gönderildi");
    expect(el.querySelector("form")).toBeNull();
  } finally {
    act(() => root.unmount());
    qc.clear();
    vi.unstubAllGlobals();
  }
});
vi.mock("@/lib/device.functions", () => ({ getExclusions: async () => [], submitReport: vi.fn() }));
