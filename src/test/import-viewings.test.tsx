import { vi, it, expect, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LibraryTransfer } from "@/components/library-transfer";
const f = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  ensure: vi.fn(),
  search: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/hooks/use-library", () => ({
  useLibrary: () => ({ prefs: { rewatches: {} }, update: f.update }),
}));
vi.mock("@/lib/api", () => ({ saveUserFilm: f.save, getUserFilm: f.read }));
vi.mock("@/lib/films.functions", () => ({ ensureFilm: f.ensure, searchFilms: f.search }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("imports a series by ID and adds older viewings without replacing a rating", async () => {
  vi.stubGlobal("confirm", () => true);
  f.read.mockResolvedValue({ watched: true, watched_on: "2025-01-03", rating: 4 });
  f.ensure.mockResolvedValue({ id: "show" });
  f.update.mockReturnValue(true);
  const refresh = vi.fn().mockResolvedValue(true);
  render(<LibraryTransfer user="demo" rows={[]} watchlist={false} refresh={refresh} />);
  fireEvent.click(screen.getByText("CSV içe ve dışa aktar"));
  fireEvent.change(screen.getByLabelText("CSV"), {
    target: {
      files: [
        {
          size: 120,
          text: async () =>
            "Name,Year,Rating,Watched Date,TMDB Ref\nSame,2020,5,2025-01-01,tmdb-tv-10",
        },
      ],
    },
  });
  fireEvent.click(await screen.findByText(/İçe aktar \(1\)/));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(f.search).not.toHaveBeenCalled();
  expect(f.ensure).toHaveBeenCalledWith({ data: { ref: "tmdb-tv-10" } });
  expect(f.save).toHaveBeenCalledWith("demo", "show", { watched_on: "2025-01-01" });
  expect(f.update.mock.calls[0]![0]({ rewatches: {} })).toEqual({
    rewatches: { show: ["2025-01-03"] },
  });
});
