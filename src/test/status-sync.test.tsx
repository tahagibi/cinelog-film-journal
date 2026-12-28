import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi, afterEach, beforeEach } from "vitest";
import { useChat } from "@/hooks/use-chat";
import { useChatStatus } from "@/hooks/use-chat-status";
import { useLibrary } from "@/hooks/use-library";
import { DeviceServices } from "@/components/device";
import type { Room } from "@/lib/social";
const { signal, publish, write } = vi.hoisted(() => ({
  write: vi.fn(async () => ""),
  signal: vi.fn(async () => {}),
  publish: vi.fn(async () => true),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat.functions", () => ({
  signalStatus: signal,
  changeChat: write,
  inboxChat: async () => ({ rooms: [{ id: "chat", deliveryThrough: "msg" }], next: null }),
}));
vi.mock("@/lib/text-posts.functions", () => ({ refreshShowcase: publish }));
vi.mock("@/lib/device.functions", () => ({
  getTopic: async () => null,
  getExclusions: async () => [],
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-social", () => ({
  useSocial: () => ({ userId: "me", tr: true, state: { error: new Error("unavailable") } }),
}));
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "me" }) }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});
it("shows typing only for this room and expires both indicators after a dropped connection", () => {
  const el = document.createElement("div"),
    root = createRoot(el);
  const room = { id: "chat", state: "active", peer: { id: "friend", name: "Friend" } } as Room;
  function Header() {
    const { label, typing } = useChatStatus(room, true, true);
    return <button onClick={() => typing(true)}>{label}</button>;
  }
  function receive(id: string) {
    act(() => {
      window.dispatchEvent(
        new CustomEvent("cinelog-status", { detail: { room: id, from: "friend", type: "typing" } }),
      );
    });
  }
  try {
    act(() => root.render(<Header />));
    receive("other");
    expect(el.textContent).toBe("");
    receive("chat");
    expect(el.textContent).toBe("Yazıyor…");
    act(() => el.querySelector("button")!.click());
    expect(signal).toHaveBeenCalledWith({ data: { room: "chat", type: "typing" } });
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(signal).toHaveBeenCalledWith({ data: { room: "chat", type: "idle" } });
    expect(el.textContent).toBe("Çevrimiçi");
    act(() => {
      vi.advanceTimersByTime(45000);
    });
    expect(el.textContent).toBe("");
  } finally {
    act(() => root.unmount());
  }
});
it("automatically republishes only selected fields and handles cover removal", async () => {
  const root = createRoot(document.createElement("div"));
  const qc = new QueryClient();
  const key = crypto.randomUUID();
  let patch!: ReturnType<typeof useLibrary>["update"];
  function App() {
    patch = useLibrary().update;
    return <DeviceServices me="me" />;
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={qc}>
          <App />
        </QueryClientProvider>,
      ),
    );
    act(() => {
      patch({ showcase: { key, chosen: ["cover"] } });
    });
    act(() => {
      patch({ cover: "new", pins: ["private"] });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(publish).toHaveBeenCalledWith({
      data: { autoKey: key, cover: "new", favorites: [], pins: [], lists: [] },
    });
    act(() => {
      patch({ cover: "" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(publish).toHaveBeenLastCalledWith({ data: expect.objectContaining({ cover: "" }) });
    expect(publish).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    qc.clear();
  }
});
it("acknowledges a received inbox preview without opening the conversation", async () => {
  const root = createRoot(document.createElement("div"));
  const qc = new QueryClient();
  function Inbox() {
    useChat(true);
    return null;
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={qc}>
          <Inbox />
        </QueryClientProvider>,
      ),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(write).toHaveBeenCalledExactlyOnceWith({
      data: { action: "delivered", room: "chat", through: "msg" },
    });
  } finally {
    act(() => root.unmount());
    qc.clear();
  }
});
