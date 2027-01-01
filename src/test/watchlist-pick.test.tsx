import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { WatchlistPick } from "@/components/watchlist-pick";
import type { VaultEntry } from "@/lib/api";
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, params }: { children: React.ReactNode; params: { ref: string } }) => (
    <a href={"/film/" + params.ref}>{children}</a>
  ),
}));
vi.mock("@/components/poster", () => ({ Poster: () => <span /> }));
vi.mock("@/components/film-name", () => ({
  FilmName: ({ title }: { title: string }) => <span>{title}</span>,
}));
function row(ref: string): VaultEntry {
  return {
    film: {
      id: ref,
      ref,
      title: ref,
      year: 2020,
      posterUrl: null,
      overview: "",
      runtime: 90,
      genres: [],
      directors: [],
      cast: [],
    },
    rating: null,
    watchedOn: null,
    hasNote: false,
  };
}
it("picks only from visible watchlist, avoids an immediate repeat and clears a removed selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"),
    root = createRoot(host);
  document.body.append(host);
  const button = () => host.querySelector("button")!;
  try {
    const rows = [row("first"), row("second")];
    await act(async () => root.render(<WatchlistPick rows={rows} />));
    await act(async () => button().click());
    const first = host.querySelector("a")!.getAttribute("href");
    await act(async () => button().click());
    expect(host.querySelector("a")!.getAttribute("href")).not.toBe(first);
    await act(async () => root.render(<WatchlistPick rows={[]} />));
    expect(button().disabled).toBe(true);
    expect(host.querySelector("a")).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
