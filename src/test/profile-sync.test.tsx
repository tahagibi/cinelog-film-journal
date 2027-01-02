import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initial } from "@/hooks/use-library";
import { AutoSync, SyncStatus } from "@/components/device";
import { cloudJSON, libraryData, syncPlan, normalizedBase, pendingFields } from "@/lib/device-sync";
const sync = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ userId: "me" }) }));
vi.mock("@/lib/i18n", () => ({ useLang: () => ({ lang: "tr" }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/device.functions", () => ({ syncLibrary: sync }));
vi.mock("@/lib/chat.functions", () => ({ signalStatus: vi.fn() }));
vi.mock("@/lib/text-posts.functions", () => ({ refreshShowcase: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const blank = libraryData(initial),
  empty = cloudJSON(blank);
const data = { ...blank, lists: [{ name: "Film", films: [] }] },
  remote = { data, version: "v1" },
  full = cloudJSON(data);
const key = "cinelog-v1:me",
  base = "cinelog-base:me";
function start() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AutoSync me="me" />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  sync.mockReset();
});
it("restores a clean device without uploading a blank library", async () => {
  sync.mockResolvedValue(remote);
  start();
  await waitFor(() => expect(localStorage.getItem(base)).toBe(full));
  expect(JSON.parse(localStorage.getItem(key)!).lists).toEqual(data.lists);
  expect(sync).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledWith({ data: undefined });
});
it("requires a decision after partial storage loss or cloud deletion", () => {
  expect(syncPlan(empty, full, remote, empty)).toBe("conflict");
  expect(syncPlan(cloudJSON({ ...blank, motion: true }), full, remote, empty)).toBe("conflict");
  expect(syncPlan(full, full, { version: "2", data: null }, empty)).toBe("conflict");
  expect(syncPlan(full, null, null, empty)).toBe("upload");
  expect(syncPlan(empty, null, null, empty)).toBe("idle");
});
it("normalizes legacy copies and lists only changed fields", () => {
  expect(normalizedBase(JSON.stringify({ ...blank, cover: undefined }))).toBe(empty);
  expect(pendingFields(full, empty, empty)).toEqual(["lists"]);
});
it("warns until an upload is acknowledged", async () => {
  localStorage.setItem(key, JSON.stringify(data));
  sync.mockResolvedValueOnce(null).mockResolvedValueOnce(remote);
  const page = start();
  expect(page.getByRole("status").textContent).toContain("Listeler");
  const leaving = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  expect(leaving()).toBe(false);
  await waitFor(() => expect(page.queryByRole("status")).toBeNull(), { timeout: 3000 });
  expect(leaving()).toBe(true);
  expect(sync).toHaveBeenLastCalledWith({ data: { version: null, payload: full } });
});
it("keeps the opt-out and shows pending categories in settings", () => {
  localStorage.setItem(key, JSON.stringify({ ...data, autoSync: false }));
  const page = render(<SyncStatus me="me" />);
  expect(page.getByRole("status").textContent).toContain("kapalı");
  expect(page.getByRole("status").textContent).toContain("Listeler");
});
it("transfers changed lists and rewatch history between two isolated device stores", async () => {
  const local = { ...data, rewatches: { film: ["2024-02-29"] } };
  let version = 0;
  let server: unknown = null;
  sync.mockImplementation(async ({ data: input }) => {
    if (input) server = { version: String(++version), data: JSON.parse(input.payload) };
    return server;
  });
  localStorage.setItem(key, JSON.stringify(local));
  const first = start();
  await waitFor(() => expect(version).toBe(1), { timeout: 3200 });
  await waitFor(() => expect(localStorage.getItem(base)).toBe(cloudJSON(local)));
  first.unmount();
  localStorage.clear();
  start();
  await waitFor(() => expect(localStorage.getItem(base)).toBe(cloudJSON(local)));
  expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
    lists: local.lists,
    rewatches: local.rewatches,
  });
  expect(version).toBe(1);
});
