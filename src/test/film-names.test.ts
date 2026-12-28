import { afterEach, expect, it, vi } from "vitest";
import { pairTitles, titleLoader } from "@/lib/film-names";
import { movieNames } from "@/lib/tmdb.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("keeps English first, with a distinct Turkish or original title", () => {
  expect(pairTitles("Inception", "Başlangıç", "Inception", null)).toMatchObject({
    primary: "Inception",
    secondary: "Başlangıç",
  });
  expect(pairTitles("Parasite", " ", "기생충", null).secondary).toBe("기생충");
  expect(pairTitles("Titanic", " TİTANİC ", "Titanic", null).secondary).toBeNull();
  expect(pairTitles("Arrival", undefined, "Arrival", null).secondary).toBeNull();
});
it("gets the official TR translation alongside the English name", async () => {
  vi.stubEnv("TMDB_API_KEY", "test");
  vi.stubGlobal("fetch", async (url: URL) => {
    expect(url.searchParams.get("language")).toBe("en-US");
    expect(url.searchParams.get("append_to_response")).toBe("translations");
    return Response.json({
      id: 27205,
      title: "Inception",
      translations: {
        translations: [{ iso_639_1: "tr", iso_3166_1: "TR", data: { title: "Başlangıç" } }],
      },
    });
  });
  expect(await movieNames(27205)).toMatchObject({ primary: "Inception", secondary: "Başlangıç" });
});
it("batches distinct visible film refs and reuses successful lookups", async () => {
  const fetchBatch = vi.fn(async (refs: string[]) =>
    Object.fromEntries(refs.map((ref) => [ref, pairTitles(ref, undefined, undefined, null)])),
  );
  const load = titleLoader(fetchBatch);
  await Promise.all(["a", "a", "b", "c", "d", "e", "f", "g"].map(load));
  expect((await load("a"))?.primary).toBe("a");
  expect(fetchBatch.mock.calls.map(([refs]) => refs.length)).toEqual([6, 1]);
});
