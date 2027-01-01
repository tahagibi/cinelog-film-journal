import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, it, expect, vi } from "vitest";
import { QuickAdd } from "@/components/picks";
const m = vi.hoisted(() => ({
  save: vi.fn(),
  read: vi.fn(),
  history: vi.fn(),
  success: vi.fn(),
  toast: vi.fn(),
  ensure: vi.fn(),
}));
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "me" }) }));
vi.mock("@/hooks/use-library", () => ({ useLibrary: vi.fn() }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => m.ensure }));
vi.mock("@/lib/films.functions", () => ({ ensureFilm: m.ensure }));
vi.mock("@/lib/api", () => ({
  getUserFilm: m.read,
  saveUserFilm: m.save,
  watchedHistory: m.history,
}));
vi.mock("sonner", () => ({
  toast: Object.assign(m.toast, { success: m.success, error: vi.fn() }),
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const film = { ref: "tmdb-12", title: "Example", posterUrl: null, year: 2025 };
function mount(watched = false) {
  m.ensure.mockResolvedValue({ id: "film" });
  m.history.mockResolvedValue([]);
  if (watched) m.history.mockResolvedValueOnce([{ film: { ref: "film", tmdbRef: film.ref } }]);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <QuickAdd film={film} />
    </QueryClientProvider>,
  );
}
it("logs today directly and restores the previous list on undo", async () => {
  const today = new Date().toLocaleDateString("sv");
  m.read
    .mockResolvedValueOnce({ on_watchlist: true, watched: false })
    .mockResolvedValueOnce({ watched: true, watched_on: today, on_watchlist: false });
  mount();
  fireEvent.click(screen.getByRole("button", { name: /İzledim/ }));
  fireEvent.click(screen.getByRole("button", { name: "Puansız arşive ekle" }));
  await waitFor(() => expect(m.success).toHaveBeenCalledTimes(1));
  expect(m.save).toHaveBeenCalledWith("me", "film", {
    watched: true,
    watched_on: today,
    on_watchlist: false,
  });
  m.success.mock.calls[0]![1].action.onClick();
  await waitFor(() =>
    expect(m.save).toHaveBeenLastCalledWith("me", "film", {
      watched: false,
      watched_on: null,
      on_watchlist: true,
    }),
  );
});
it("never overwrites an existing watch date or rating", async () => {
  m.read.mockResolvedValue({ watched: true, watched_on: "2020-02-02", rating: 5 });
  mount();
  fireEvent.click(screen.getByRole("button", { name: /İzledim/ }));
  fireEvent.click(screen.getByRole("button", { name: "Puansız arşive ekle" }));
  await waitFor(() => expect(m.toast).toHaveBeenCalledWith("Zaten arşivinde"));
  expect(m.save).not.toHaveBeenCalled();
});
it("keeps the plus action separate", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: /İzleme listesine/ }));
  await waitFor(() => expect(m.save).toHaveBeenCalledWith("me", "film", { on_watchlist: true }));
});

it("indexes the shared vault once per snapshot, including TMDB aliases", async () => {
  const { watchedIndex } = await import("@/lib/watched-index");
  const rows = [
    { film: { ref: "catalogue", tmdbRef: "tmdb-12" } },
  ] as import("@/lib/api").VaultEntry[];
  const index = watchedIndex(rows);
  expect(watchedIndex(rows)).toBe(index);
  expect(index.has("tmdb-12")).toBe(true);
  expect(index.has("catalogue")).toBe(true);
  expect(watchedIndex([]).has("catalogue")).toBe(false);
});

it("saves an optional half-star rating alongside the watched date", async () => {
  m.read.mockResolvedValue(null);
  mount();
  fireEvent.click(screen.getByRole("button", { name: /İzledim/ }));
  expect(m.save).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "Puanla ve arşive ekle" }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith(
      "me",
      "film",
      expect.objectContaining({ rating: 0.5, watched: true }),
    ),
  );
});

it("removes a watched title from the poster without touching watchlist or reviews and allows undo", async () => {
  m.read
    .mockResolvedValueOnce({
      watched: true,
      watched_on: "2026-04-01",
      rating: 4.5,
      on_watchlist: true,
    })
    .mockResolvedValueOnce({ watched: false, watched_on: null, rating: null, on_watchlist: true });
  mount(true);
  fireEvent.click(await screen.findByRole("button", { name: /İzledim işaretini kaldır/ }));
  await waitFor(() =>
    expect(m.save).toHaveBeenCalledWith("me", "film", {
      watched: false,
      watched_on: null,
      rating: null,
    }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  await screen.findByRole("button", { name: "İzledim · Example", pressed: false });
  m.success.mock.calls[0]![1].action.onClick();
  await waitFor(() =>
    expect(m.save).toHaveBeenLastCalledWith("me", "film", {
      watched: true,
      watched_on: "2026-04-01",
      rating: 4.5,
    }),
  );
});
it("refreshes an outdated checkmark without adding the film again", async () => {
  m.read.mockResolvedValueOnce({ watched: false });
  mount(true);
  fireEvent.click(await screen.findByRole("button", { pressed: true }));
  await screen.findByRole("button", { name: "İzledim · Example", pressed: false });
  expect(m.save).not.toHaveBeenCalled();
});
it("toggles off using the same button after rating", async () => {
  mount();
  m.history.mockResolvedValueOnce([{ film }]);
  m.read
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ watched: true, rating: 4, watched_on: "2026-10-01" });
  fireEvent.click(screen.getByRole("button", { name: "İzledim · Example" }));
  fireEvent.click(document.querySelector('[data-star="4"]')!);
  fireEvent.click(screen.getByRole("button", { name: "Puanla ve arşive ekle" }));
  const checked = await screen.findByRole("button", { pressed: true });
  await waitFor(() => expect(checked).toBeEnabled());
  fireEvent.click(checked);
  await waitFor(() => expect(m.save).toHaveBeenCalledTimes(2));
  expect(m.save.mock.calls[1]![2]).toEqual({ watched: false, watched_on: null, rating: null });
});

it("shows a watchlist tick for both Insomnia identifiers with a single list query", async () => {
  const insomnia = { ...film, ref: "tmdb-320", title: "Insomnia" };
  const saved = { ...insomnia, ref: "local-film", tmdbRef: insomnia.ref };
  m.history.mockImplementation(async (_id, list) => (list ? [{ film: saved }] : []));
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 30000 } },
  });
  render(
    <QueryClientProvider client={qc}>
      <QuickAdd film={insomnia} />
      <QuickAdd film={saved} />
    </QueryClientProvider>,
  );
  const checked = await screen.findAllByRole("button", {
    name: "İzleme listende · Insomnia",
    pressed: true,
  });
  expect(checked).toHaveLength(2);
  expect(checked[0]!.querySelector(".lucide-check")).not.toBeNull();
  expect(
    screen.getAllByRole("button", { name: "İzledim · Insomnia", pressed: false }),
  ).toHaveLength(2);
  expect(m.history.mock.calls.filter((c) => c[1] === true)).toHaveLength(1);
  fireEvent.click(checked[0]!);
  expect(m.save).not.toHaveBeenCalled();
});
it("updates both icons when moving from the watchlist to watched and undoing", async () => {
  let listed = true;
  m.ensure.mockResolvedValue({ id: "film" });
  m.history.mockImplementation(async (_id, list = false) => (list === listed ? [{ film }] : []));
  m.read.mockImplementation(async () => ({
    watched: !listed,
    on_watchlist: listed,
    watched_on: new Date().toLocaleDateString("sv"),
    rating: null,
  }));
  m.save.mockImplementation(async (_u, _id, patch) => {
    listed = patch.on_watchlist;
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <QuickAdd film={film} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: /İzleme listende/, pressed: true });
  fireEvent.click(screen.getByRole("button", { name: /İzledim/ }));
  fireEvent.click(screen.getByRole("button", { name: "Puansız arşive ekle" }));
  await screen.findByRole("button", { name: /İzledim işaretini kaldır/, pressed: true });
  expect(
    screen.getByRole("button", { name: /İzleme listesine ekle/, pressed: false }),
  ).toBeInTheDocument();
  m.success.mock.calls[0]![1].action.onClick();
  await screen.findByRole("button", { name: /İzleme listende/, pressed: true });
  expect(screen.getByRole("button", { name: /İzledim ·/, pressed: false })).toBeInTheDocument();
});
