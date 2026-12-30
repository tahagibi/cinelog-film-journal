import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { OfficialMark } from "@/components/official";
import { OFFICIAL } from "@/lib/official";
import { BadgeContext } from "@/lib/badge-context";
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
afterEach(cleanup);
it("honors badge revocation and preserves the official mark", () => {
  const row = (ids: string[]) => (
    <BadgeContext.Provider value={new Set(ids)}>
      <OfficialMark id="member" />
      <OfficialMark id={OFFICIAL} />
    </BadgeContext.Provider>
  );
  const view = render(row(["member"]));
  expect(screen.getByLabelText("Doğrulanmış hesap")).toBeVisible();
  view.rerender(row([]));
  expect(screen.queryByLabelText("Doğrulanmış hesap")).toBeNull();
  expect(screen.getByLabelText("Resmî CineLog hesabı")).toBeVisible();
});
it("opens an explanation without following the surrounding link", async () => {
  const click = vi.fn();
  render(
    <BadgeContext.Provider value={new Set(["member"])}>
      <a href="#member" onClick={click}>
        <OfficialMark id="member" />
      </a>
    </BadgeContext.Provider>,
  );
  fireEvent.click(screen.getByLabelText("Doğrulanmış hesap"));
  expect(await screen.findByText("Bu hesap CineLog tarafından doğrulanmıştır.")).toBeVisible();
  expect(click).not.toHaveBeenCalled();
});
