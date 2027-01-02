import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { Compose } from "@/components/posts";

const account = vi.hoisted(() => ({ userId: "a" }));
vi.mock("@/hooks/use-me", () => ({ useMe: () => account }));
vi.mock("@/hooks/use-social", () => ({
  useSocial: () => ({ tr: true, state: { isError: true, error: new Error("unavailable") } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (v: string) => v }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/text-posts.functions", () => ({
  readText: vi.fn(),
  writeText: vi.fn(async () => true),
}));
vi.mock("@/lib/films.functions", () => ({ ensureFilm: vi.fn(), searchFilms: vi.fn() }));
vi.mock("@/components/journal", () => ({ More: vi.fn() }));
vi.mock("@/components/review-composer", () => ({ ReviewComposer: vi.fn() }));

function show(client = new QueryClient()) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Compose />
      </QueryClientProvider>,
    ),
  );
  return {
    container,
    field: container.querySelector("textarea")!,
    spoiler: container.querySelector<HTMLInputElement>('input[role="switch"]')!,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}
afterEach(() => {
  sessionStorage.clear();
  account.userId = "a";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("keeps the post composer free of the KVKK notice", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const view = show();
  expect(view.field).toBeTruthy();
  expect(view.container.querySelector('a[href="/kvkk"]')).toBeNull();
  expect(view.container.textContent).not.toContain("Paylaşım ve taslaklar");
  view.unmount();
});
it("restores text and spoiler only for the same account and supports discarding", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const view = show();
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
      view.field,
      "Film notum",
    );
    view.field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(view.spoiler.checked).toBe(false);
  act(() => view.spoiler.click());
  expect(view.spoiler.checked).toBe(true);
  view.unmount();
  account.userId = "b";
  const other = show();
  expect(other.field.value).toBe("");
  other.unmount();
  account.userId = "a";
  const restored = show();
  expect(restored.field.value).toBe("Film notum");
  expect(restored.spoiler.checked).toBe(true);
  vi.spyOn(window, "confirm").mockReturnValue(true);
  act(() =>
    Array.from(restored.container.querySelectorAll("button"))
      .find((b) => b.textContent === "Taslağı sil")!
      .click(),
  );
  expect(restored.field.value).toBe("");
  expect(restored.spoiler.checked).toBe(false);
  expect(sessionStorage.length).toBe(0);
  restored.unmount();
});
it("offers text and film flows when the RPC is absent", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const view = show();
  const buttons = Array.from(view.container.querySelectorAll("button")).map((b) => b.textContent);
  expect(buttons).toContain("+ Film");
  expect(buttons).toContain("Paylaş");
  view.unmount();
});
it("publishes text without a film and clears the draft on success", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const { writeText } = await import("@/lib/text-posts.functions");
  sessionStorage.setItem(
    "cinelog-compose:a:home",
    JSON.stringify({ body: " muazzam ", spoiler: false }),
  );
  const view = show();
  const button = Array.from(view.container.querySelectorAll("button")).find(
    (b) => b.textContent === "Paylaş",
  )!;
  expect(button.disabled).toBe(false);
  await act(async () => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  expect(writeText).toHaveBeenCalledWith({
    data: { action: "publish", body: "muazzam", spoiler: false },
  });
  expect(view.field.value).toBe("");
  view.unmount();
});
it("inserts an emoji at the cursor and restores focus without posting", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  sessionStorage.setItem("cinelog-compose:a:home", JSON.stringify({ body: "Film harika" }));
  const view = show();
  view.field.focus();
  view.field.setSelectionRange(5, 5);
  await act(async () =>
    view.container.querySelector<HTMLButtonElement>('[aria-label="Emoji ekle"]')!.click(),
  );
  const emoji = Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent === "🎬",
  )!;
  await act(async () => {
    emoji.click();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(view.field.value).toBe("Film 🎬harika");
  expect(document.activeElement).toBe(view.field);
  expect(view.field.selectionStart).toBe(7);
  view.unmount();
});
it("allows photo-only uploads and supports selecting multiple images", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("createImageBitmap", async () => ({ width: 320, height: 200, close: vi.fn() }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const jpeg = "data:image/jpeg;base64,/9j/AA==";
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(jpeg);
  const { writeText } = await import("@/lib/text-posts.functions");
  const view = show();
  try {
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.multiple).toBe(true);
    Object.defineProperty(input, "files", {
      value: [
        new File(["a"], "a.png", { type: "image/png" }),
        new File(["b"], "b.png", { type: "image/png" }),
      ],
    });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const button = Array.from(view.container.querySelectorAll("button")).find(
      (b) => b.textContent === "Paylaş",
    )!;
    expect(button.disabled).toBe(false);
    await act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    expect(writeText).toHaveBeenCalledWith({
      data: { action: "publish", spoiler: false, body: "", photos: [jpeg, jpeg] },
    });
  } finally {
    view.unmount();
  }
});
vi.mock("@/lib/device.functions", () => ({ getExclusions: async () => [], submitReport: vi.fn() }));
vi.mock("@/lib/chat.functions", () => ({ inboxChat: vi.fn(), changeChat: vi.fn() }));
it("selects a reply audience in place and keeps the draft", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  sessionStorage.setItem("cinelog-compose:a:home", JSON.stringify({ body: "Film harika" }));
  const view = show();
  try {
    const trigger = view.container.querySelector<HTMLButtonElement>(
      '[aria-label^="Kim yanıtlayabilir"]',
    )!;
    expect(trigger.textContent).toBe("Herkes yanıtlayabilir");
    await act(async () => {
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    });
    const options = document.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    expect(options).toHaveLength(3);
    expect(options[0]?.getAttribute("aria-checked")).toBe("true");
    await act(async () => options[1]!.click());
    expect(trigger.textContent).toBe("Takip ettiklerim yanıtlayabilir");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(view.field.value).toBe("Film harika");
  } finally {
    view.unmount();
  }
});

it("shows a saved post without waiting for refetch and leaves other profiles alone", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient();
  const key = ["text-posts", "a", "stream", "explore", undefined, null];
  const other = ["text-posts", "a", "stream", undefined, "b", null];
  const empty = { pages: [{ items: [], next: 8 }], pageParams: [0] };
  client.setQueryData(key, empty);
  client.setQueryData(other, empty);
  vi.spyOn(client, "invalidateQueries").mockImplementation(() => new Promise<void>(() => {}));
  const { writeText } = await import("@/lib/text-posts.functions");
  const saved = { id: "a_1", author: { id: "a" }, body: "hızlı" };
  vi.mocked(writeText as () => Promise<unknown>).mockResolvedValueOnce(saved);
  sessionStorage.setItem("cinelog-compose:a:home", JSON.stringify({ body: "hızlı" }));
  const view = show(client);
  await act(async () => {
    Array.from(view.container.querySelectorAll("button"))
      .find((b) => b.textContent === "Paylaş")!
      .click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  expect(view.field.value).toBe("");
  expect(client.getQueryData(key)).toMatchObject({ pages: [{ items: [saved], next: 9 }] });
  expect(client.getQueryData(other)).toEqual(empty);
  view.unmount();
});
it("restores reply restrictions, poll edits and attachments, then clears all on discard", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const key = "cinelog-compose:a:home";
  sessionStorage.setItem(
    key,
    JSON.stringify({ body: "Film?", audience: "closed", poll: ["Alien", "Arrival"] }),
  );
  sessionStorage.setItem(key + ":photos", JSON.stringify(["data:image/jpeg;base64,/9j/AA=="]));
  const first = show();
  const option = first.container.querySelector<HTMLInputElement>('input[placeholder="Seçenek 2"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(option, "Dune");
    option.dispatchEvent(new Event("input", { bubbles: true }));
  });
  first.unmount();
  const second = show();
  expect(second.container.textContent).toContain("Yanıtlar kapalı");
  expect(
    second.container.querySelector<HTMLInputElement>('input[placeholder="Seçenek 2"]')?.value,
  ).toBe("Dune");
  expect(second.container.querySelector("img")?.src).toContain("data:image/jpeg");
  vi.spyOn(window, "confirm").mockReturnValue(true);
  act(() =>
    Array.from(second.container.querySelectorAll("button"))
      .find((b) => b.textContent === "Taslağı sil")!
      .click(),
  );
  expect(sessionStorage.length).toBe(0);
  expect(second.container.querySelector("img")).toBeNull();
  second.unmount();
});
