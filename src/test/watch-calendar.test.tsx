import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { Calendar } from "@/components/diary";
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({ prefs: { rewatches: { film: ["2024-02-29", "2024-02-29"] } } }),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
it("navigates years and months and filters all viewings on a leap day", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const click = async (name: string) => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === name || b.getAttribute("aria-label") === name,
    )!;
    expect(button, name).toBeTruthy();
    await act(async () => button.click());
  };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2025, 0, 1, 12));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  try {
    await act(async () =>
      root.render(
        <Calendar
          rows={[
            {
              watchedOn: "2024-02-15",
              film: {
                id: "film",
                ref: "film",
                title: "Arrival",
                posterUrl: null,
                year: 2016,
                genres: [],
                overview: "",
                runtime: null,
                cast: [],
                directors: [],
              },
              rating: null,
              hasNote: false,
            },
          ]}
        />,
      ),
    );
    el.querySelector("summary")!.click();
    await click("Önceki ay");
    await click("Aralık 2024");
    await click("Şubat");
    expect(el.querySelectorAll("time")).toHaveLength(3);
    await click("29 Şubat 2024 · 2 izleme");
    expect(el.querySelectorAll("time")).toHaveLength(2);
    await click("Tüm ay");
    expect(el.querySelectorAll("time")).toHaveLength(3);
    await click("Şubat 2024");
    await click("Sonraki yıl");
    await click("Şubat");
    expect(el.textContent).toContain("Bu ay kayıt yok.");
    await click("Şubat 2025");
    await click("Bu aya dön");
    expect(el.textContent).toContain("Ocak 2025");
  } finally {
    act(() => root.unmount());
    el.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
