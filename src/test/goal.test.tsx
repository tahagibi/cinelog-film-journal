import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Goal } from "@/components/diary";
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "goal-test" }) }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
it("saves an adjusted preset, discards edits and removes the goal", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const click = (name: string) =>
    act(() => {
      Array.from(container.querySelectorAll("button"))
        .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!
        .click();
    });
  const bar = () => container.querySelector('[role="progressbar"]');
  try {
    act(() => root.render(<Goal year={2026} rows={[]} />));
    click("Hedef belirle");
    click("12");
    click("Hedefi artır");
    click("Kaydet");
    expect(bar()?.getAttribute("aria-valuemax")).toBe("13");
    click("Hedefi düzenle");
    click("100");
    click("İptal");
    expect(bar()?.getAttribute("aria-valuemax")).toBe("13");
    click("Hedefi düzenle");
    click("Hedefi kaldır");
    expect(bar()).toBeNull();
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    localStorage.removeItem("cinelog-v1:goal-test");
  }
});
