import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { vi, it, expect } from "vitest";
import { MobileActions } from "@/components/mobile-actions";
const location = vi.hoisted(() => ({ pathname: "/feed", search: { tab: "notifications" } }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (s: { location: typeof location }) => unknown }) =>
    select({ location }),
  Link: ({ children, className, ...props }: ComponentProps<"a">) => (
    <a className={className} aria-current={props["aria-current"]}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr", t: () => "Ayarlar" }) }));
vi.mock("@/components/search", () => ({
  SearchButton: ({ onToggle }: { onToggle: (v: boolean) => void }) => (
    <button onClick={() => onToggle(true)} onBlur={() => onToggle(false)}>
      Ara
    </button>
  ),
}));
it("keeps messages last and highlights only the open mobile action", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const active = () => el.querySelectorAll("a.bg-primary");
  try {
    for (const [path, tab, label] of [
      ["/feed", "notifications", "Bildirimler"],
      ["/feed", "saved", "Kaydedilenler"],
      ["/settings", "", "Ayarlar"],
      ["/feed", "messages", "Mesajlar"],
    ] as const) {
      location.pathname = path;
      location.search.tab = tab;
      act(() => root.render(<MobileActions alerts={2} unread={1} />));
      expect(active()).toHaveLength(1);
      expect(active()[0]?.textContent).toContain(label);
    }
    expect(el.querySelector("a:last-child")).toBe(active()[0]);
    const search = el.querySelector("button")!;
    act(() => {
      search.focus();
      search.click();
    });
    expect(active()).toHaveLength(0);
    act(() => search.blur());
    expect(active()[0]?.textContent).toContain("Mesajlar");
    location.search.tab = "";
    act(() => root.render(<MobileActions alerts={0} unread={0} />));
    expect(active()).toHaveLength(0);
  } finally {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
  }
});
