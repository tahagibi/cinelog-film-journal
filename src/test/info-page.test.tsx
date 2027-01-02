import { titles, type InfoKey } from "@/lib/info-titles";
import { afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Ctx, pageTitle } from "@/lib/i18n";
import { InfoPage } from "@/components/info-page";
import { InfoLinks } from "@/components/info-links";
import { afterLogin } from "@/lib/account-path";
afterEach(cleanup);
for (const lang of ["tr", "en"] as const) {
  for (const page of Object.keys(titles) as InfoKey[]) {
    it(lang + " public " + page, () => {
      const { container } = render(
        <Ctx.Provider value={{ lang, setLang: vi.fn() }}>
          <InfoPage page={page} />
        </Ctx.Provider>,
      );
      const heading = screen.getByRole("heading", { level: 1 }).textContent;
      expect(pageTitle(lang, "/" + page)).toBe(heading + " · CineLog");
      expect(container.querySelector('a[aria-current="page"]')?.textContent).toBe(heading);
      expect(container.querySelectorAll("nav a")).toHaveLength(Object.keys(titles).length);
      expect(container.querySelectorAll("main section").length).toBeGreaterThanOrEqual(4);
      if (page === "privacy")
        expect(container.querySelector("main section p")?.textContent).toContain("CineLog");
      if (page === "changelog") expect(container.textContent).toContain("2027");
      const link = container.querySelector("footer a:last-child") as HTMLAnchorElement;
      expect(afterLogin(link.search)).toBe("/settings?section=help");
    });
  }
}
it("keeps the registration tab open", () => {
  render(<InfoLinks separate />);
  for (const link of screen.getAllByRole("link")) {
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  }
});
it("limits feedback redirects to the exact internal destination", () => {
  for (const next of [
    "//external.invalid",
    "/settings?section=help&next=/admin",
    "/settings?section=account",
  ])
    expect(afterLogin("?next=" + encodeURIComponent(next))).toBe("/feed");
});
