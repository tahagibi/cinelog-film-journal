import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { ChatImage, Messages } from "@/components/messages";

const chat = vi.hoisted(() => {
  const room = {
    id: "chat",
    state: "waiting",
    name: "Member",
    peer: { id: "person", name: "Member", photo: "/peer.jpg" },
    members: [],
    portraits: { me: "/me.jpg", person: "/peer.jpg" },
    preview: { body: "Selam", mine: true, created: "2026-12-27T12:00:00Z" },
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
vi.mock("@/lib/api", () => ({
  connections: async () => [],
  memberPage: async (q: string) => ({
    next: null,
    items: [
      {
        user_id: q || "friend",
        username: q || "friend",
        display_name: q || "Friend",
        avatar_url: null,
      },
    ],
  }),
  searchProfiles: async (q: string) => [
    { user_id: q, username: q, display_name: q, avatar_url: null },
  ],
}));
vi.mock("@/lib/social", () => ({ pollRules: vi.fn() }));
vi.mock("@/components/posts", () => ({
  FilmPicker: () => <button>Film</button>,
  Photo: () => <button>Fotoğraf</button>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat.functions", () => ({
  inboxChat: vi.fn(async () => ({ rooms: [{ ...chat.room, messages: [] }], next: null })),
  readChat: vi.fn(async (_arg: { data: { before?: number } }) => ({
    ...chat.room,
    before: undefined as number | undefined,
  })),
  chatPhoto: vi.fn(),
  signalStatus: vi.fn(async () => {}),
  signalChat: vi.fn(),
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
    const input = el.querySelector<HTMLTextAreaElement>('textarea[placeholder="Mesaj yaz"]')!;
    expect(input).toBeTruthy();
    expect(el.textContent).not.toContain("Yeni sohbet");
    expect(el.querySelector('[aria-label="Sesli ara"]')).toBeNull();
    expect(el.querySelector('[aria-label="Görüntülü ara"]')).toBeNull();
    expect(el.querySelector('[aria-label="Sohbet seçenekleri"]')).toBeTruthy();
    expect(el.textContent).not.toContain("Fotoğraf");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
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
    expect(el.querySelector("#message-m")?.classList.contains("flex-row-reverse")).toBe(true);
    expect(el.querySelector("#message-m img")?.getAttribute("src")).toBe("/me.jpg");
    act(() => el.querySelector<HTMLButtonElement>('[aria-label="Mesajlara dön"]')!.click());
    expect(el.textContent).toContain("Yeni sohbet");
  } finally {
    act(() => root.unmount());
    qc.clear();
    vi.unstubAllGlobals();
  }
});
vi.mock("@/lib/device.functions", () => ({ getExclusions: async () => [], submitReport: vi.fn() }));

it.each([false, true])("starts a conversation using the plus menu (group=%s)", async (group) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  chat.write.mockClear();
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el),
    qc = new QueryClient();
  async function wait(ms = 20) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }
  function button(text: string) {
    const found = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes(text),
    );
    expect(found, text).toBeTruthy();
    return found!;
  }
  function click(text: string) {
    act(() => button(text).click());
  }
  function enter(placeholder: string, value: string) {
    const input = document.querySelector<HTMLInputElement>(
      'input[placeholder="' + placeholder + '"]',
    )!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  async function choose(name: string) {
    enter("Kullanıcı ara", name);
    await wait(300);
    await wait();
    click("@" + name);
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={qc}>
          <Messages />
        </QueryClientProvider>,
      ),
    );
    await wait();
    expect(button("Member").querySelector("img")?.getAttribute("src")).toBe("/peer.jpg");
    expect(button("Member").textContent).toContain("Sen: Selam");
    expect(button("Member").querySelector("time")?.textContent).toContain("27");
    click("Okunmamış");
    expect(el.textContent).not.toContain("Sen: Selam");
    click("İstekler");
    expect(el.textContent).toContain("Sen: Selam");
    expect(el.querySelector('input[placeholder="Grup adı"]')).toBeNull();
    click("Yeni sohbet");
    click(group ? "Grup oluştur" : "Yeni mesaj");
    await wait();
    expect(button("@friend")).toBeTruthy();
    if (group) enter("Grup adı", " Film gecesi ");
    await choose("ali");
    if (group) {
      expect(button("Grup oluştur · 1/9").disabled).toBe(true);
      await choose("deniz");
      click("Grup oluştur · 2/9");
    }
    await wait();
    await wait();
    expect(chat.write).toHaveBeenCalledWith({
      data: {
        action: "createRoom",
        members: group ? ["ali", "deniz"] : ["ali"],
        group,
        name: group ? "Film gecesi" : "",
      },
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(button("Member").getAttribute("aria-pressed")).toBe("true");
  } finally {
    act(() => root.unmount());
    el.remove();
    qc.clear();
    vi.unstubAllGlobals();
  }
});
it("offers report and asks before blocking from a pending chat", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  chat.write.mockClear();
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el),
    qc = new QueryClient();
  async function click(label: string, scope: string) {
    const btn = Array.from(document.querySelectorAll<HTMLButtonElement>(scope)).find(
      (b) => b.textContent === label,
    )!;
    expect(btn).toBeTruthy();
    await act(async () => btn.click());
  }
  async function menu() {
    const trigger = el.querySelector<HTMLButtonElement>('[aria-label="Sohbet seçenekleri"]')!;
    await act(async () => {
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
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
    for (let i = 0; i < 3; i++)
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
    expect(document.querySelector('[role="log"]')?.classList.contains("overflow-y-auto")).toBe(
      true,
    );
    await menu();
    await click("Şikâyet et", '[role="menuitem"]');
    expect(document.querySelector('[role="dialog"] button[aria-haspopup="menu"]')).toBeTruthy();
    await click("İptal", '[role="dialog"] button');
    await menu();
    await click("Engelle", '[role="menuitem"]');
    expect(chat.write).not.toHaveBeenCalled();
    await click("Engelle", '[role="alertdialog"] button');
    expect(chat.write).toHaveBeenCalledWith({
      data: { action: "block", user: "person", enabled: true },
    });
  } finally {
    act(() => root.unmount());
    el.remove();
    qc.clear();
    vi.unstubAllGlobals();
  }
});

it("enlarges a photo in a closable viewer and supports zooming", async () => {
  const { render, screen, fireEvent, cleanup } = await import("@testing-library/react/pure");
  try {
    render(<ChatImage tr src="/example.jpg" />);
    fireEvent.click(screen.getByRole("button", { name: "Fotoğrafı büyüt" }));
    expect(screen.getByRole("dialog")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Yakınlaştır" }));
    expect(screen.getByRole("button", { name: "Küçült" })).toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  } finally {
    cleanup();
  }
});

it("only marks visible messages and retries a failed receipt", async () => {
  const { useVisibleReceipt } = await import("@/hooks/use-chat-history");
  const { useRef } = await import("react");
  const { render, act: step } = await import("@testing-library/react/pure");
  const qc = new QueryClient();
  const receipt = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("chat");
  chat.write.mockImplementation(receipt);
  const room = {
    ...chat.room,
    state: "active",
    unread: 1,
    messages: [{ id: "seen" }],
  } as unknown as import("@/lib/social").Room;
  function View() {
    const log = useRef<HTMLDivElement>(null);
    useVisibleReceipt(log, room, false, "me");
    return (
      <div ref={log}>
        <div id="message-seen" />
      </div>
    );
  }
  vi.useFakeTimers();
  const view = render(
    <QueryClientProvider client={qc}>
      <View />
    </QueryClientProvider>,
  );
  try {
    const log = view.container.firstElementChild!;
    const node = log.firstElementChild!;
    let y = 600;
    log.getBoundingClientRect = () => new DOMRect(0, 0, 320, 400);
    node.getBoundingClientRect = () => new DOMRect(0, y, 140, 50);
    log.dispatchEvent(new Event("scroll"));
    await step(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    expect(receipt).not.toHaveBeenCalled();
    y = 200;
    log.dispatchEvent(new Event("scroll"));
    await step(async () => {
      await vi.advanceTimersByTimeAsync(2300);
    });
    expect(receipt).toHaveBeenCalledTimes(2);
    expect(receipt).toHaveBeenCalledWith({
      data: { room: "chat", action: "readRoom", through: "seen" },
    });
  } finally {
    view.unmount();
    qc.clear();
    vi.useRealTimers();
  }
});

it("loads another 30 messages only when scrolling up near the top", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const { readChat } = await import("@/lib/chat.functions");
  const read = vi.mocked(readChat);
  const el = document.createElement("div"),
    root = createRoot(el),
    qc = new QueryClient();
  const page = (start: number) => ({
    ...chat.room,
    before: start > 1 ? start : undefined,
    messages: Array.from({ length: 30 }, (_, i) => ({
      id: String(start + i),
      author: { id: "me", username: "me" },
      body: "Message " + (start + i),
      created: new Date().toISOString(),
      reactions: [],
    })),
  });
  read.mockClear();
  read.mockResolvedValueOnce(page(31) as unknown as Awaited<ReturnType<typeof readChat>>);
  read.mockResolvedValueOnce(page(1) as unknown as Awaited<ReturnType<typeof readChat>>);
  const flush = async () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 35));
    });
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
    expect(read).toHaveBeenCalledTimes(1);
    const log = el.querySelector<HTMLElement>('[role="log"]')!;
    Object.defineProperties(log, { scrollHeight: { value: 3500 }, clientHeight: { value: 610 } });
    const scroll = (y: number) =>
      act(() => {
        log.scrollTop = y;
        log.dispatchEvent(new Event("scroll"));
      });
    scroll(900);
    scroll(450);
    expect(read).toHaveBeenCalledTimes(1);
    scroll(100);
    await flush();
    expect(read).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ before: 31, limit: 30 }),
    });
    expect(log.querySelectorAll('[id^="message-"]')).toHaveLength(60);
    scroll(20);
    expect(read).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    qc.clear();
    vi.unstubAllGlobals();
  }
});

it("searches members on later inbox pages without a manual click", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const { inboxChat } = await import("@/lib/chat.functions");
  const page = vi.mocked(inboxChat);
  page
    .mockResolvedValueOnce({
      rooms: Array.from({ length: 10 }, (_, i) => ({ ...chat.room, id: String(i) })),
      next: 10,
    } as unknown as Awaited<ReturnType<typeof inboxChat>>)
    .mockResolvedValueOnce({
      rooms: [
        {
          ...chat.room,
          group: true,
          id: "11",
          name: "Film gecesi",
          members: [{ id: "other", username: "galaxytester", name: "Tester" }],
        },
      ],
      next: null,
    } as unknown as Awaited<ReturnType<typeof inboxChat>>);
  const el = document.createElement("div");
  const root = createRoot(el);
  const qc = new QueryClient();
  const flush = (ms: number) =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={qc}>
          <Messages />
        </QueryClientProvider>,
      ),
    );
    await flush(50);
    expect(el.textContent).not.toContain("Film gecesi");
    const input = el.querySelector('input[type="search"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "@galaxytester",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await flush(330);
    await flush(40);
    expect(el.textContent).toContain("Film gecesi");
  } finally {
    act(() => root.unmount());
    qc.clear();
    vi.unstubAllGlobals();
  }
});
