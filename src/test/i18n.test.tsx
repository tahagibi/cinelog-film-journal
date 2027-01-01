import { it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { pageTitle, translate } from "@/lib/i18n";
import { LangProvider, LangSwitch } from "@/components/language";
import { CineLoading } from "@/components/cine-loading";
import { displayDate } from "@/lib/display-date";
afterEach(() => {
  cleanup();
  localStorage.removeItem("cinelog-lang");
  document.documentElement.lang = "en";
});
it("switches language for loading, recovery and screen reader text and retains it on reload", () => {
  localStorage.setItem("cinelog-lang", "tr");
  const view = (
    <LangProvider>
      <LangSwitch />
      <CineLoading />
    </LangProvider>
  );
  render(view);
  expect(screen.getByText("Yenile")).toBeTruthy();
  expect(screen.getByText("Yükleniyor")).toBeTruthy();
  fireEvent.click(screen.getByText("EN"));
  expect(document.documentElement.lang).toBe("en");
  expect(screen.getByText("Loading")).toBeTruthy();
  expect(screen.queryByText("Yenile")).toBeNull();
  cleanup();
  render(view);
  expect(screen.getByText("Reload")).toBeTruthy();
  fireEvent.click(screen.getByText("TR"));
  expect(localStorage.getItem("cinelog-lang")).toBe("tr");
});
it("localizes account, film and navigation titles and dates", () => {
  expect(pageTitle("tr", "/feed", "messages")).toBe("Mesajlar · CineLog");
  expect(pageTitle("en", "/feed", "notifications")).toBe("Notifications · CineLog");
  expect(pageTitle("tr", "/forgot-password")).toBe("Şifremi unuttum · CineLog");
  expect(pageTitle("en", "/admin")).toBe("Admin panel · CineLog");
  expect(pageTitle("tr", "/review/123")).toBe("İnceleme · CineLog");
  expect(displayDate("2026-12-31", true, "full")).toContain("Ara");
  expect(displayDate("2026-12-31", false, "full")).toContain("Dec");
});
it("covers direct dictionary keys and user-facing database errors across routes and components", () => {
  const files = import.meta.glob<string>(
    ["../components/**/*.tsx", "../routes/**/*.tsx", "../lib/api.ts"],
    { query: "?raw", import: "default", eager: true },
  );
  expect(Object.keys(files).length).toBeGreaterThan(60);
  const missing = new Set<string>();
  for (const source of Object.values(files)) {
    for (const [, k] of source.matchAll(/(?:\bt\(\s*"([^"\n]+)"\s*\))/g)) {
      if (
        k &&
        translate("tr", k) === k &&
        !["Western", "Film", "CineLog", "Spam", "Spoiler"].includes(k)
      )
        missing.add(k);
    }
    for (const [, k] of source.matchAll(/"(Could not [^"\n]+)"/g)) {
      if (k && source === files["../lib/api.ts"] && translate("tr", k) === k) missing.add(k);
    }
  }
  expect([...missing]).toEqual([]);
});
