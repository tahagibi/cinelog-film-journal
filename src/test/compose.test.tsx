import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { Compose } from "@/components/posts";

const account = vi.hoisted(() => ({ userId: "a" }));
vi.mock("@/hooks/use-me", () => ({ useMe: () => account }));
vi.mock("@/hooks/use-social", () => ({
  useSocial: () => ({ tr: true, state: { isError: true } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: (v: string) => v }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/films.functions", () => ({ ensureFilm: vi.fn(), searchFilms: vi.fn() }));
vi.mock("@/components/journal", () => ({ More: vi.fn() }));
vi.mock("@/components/review-composer", () => ({ ReviewComposer: vi.fn() }));

function show() {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Compose />
      </QueryClientProvider>,
    ),
  );
  return {
    container,
    field: container.querySelector("textarea")!,
    spoiler: container.querySelector("input")!,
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
  act(() => view.spoiler.click());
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
  expect(sessionStorage.length).toBe(0);
  restored.unmount();
});
it("offers the film flow without a disabled social submit button", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const view = show();
  const buttons = Array.from(view.container.querySelectorAll("button")).map((b) => b.textContent);
  expect(buttons).toContain("+ Film");
  expect(buttons).not.toContain("Paylaş");
  view.unmount();
});
