import { afterEach, it, expect, vi } from "vitest";
import {
  searchMovies,
  movieDetails,
  extraDetails,
  movieNames,
  similarFilms,
} from "@/lib/tmdb.server";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("keeps TV separate from a movie with the same ID across search, details, names and similar titles", async () => {
  vi.stubEnv("TMDB_API_KEY", "test");
  const show = {
    id: 523,
    name: "Dawn",
    first_air_date: "2020-01-01",
    number_of_seasons: 3,
    number_of_episodes: 36,
    genre_ids: [10765],
    translations: {
      translations: [{ iso_639_1: "tr", iso_3166_1: "TR", data: { name: "Şafak" } }],
    },
  };
  vi.stubGlobal("fetch", async (url: URL) => {
    if (url.pathname === "/3/movie/523") return Response.json({ id: 523, title: "Other" });
    if (url.pathname === "/3/tv/523") return Response.json(show);
    if (url.pathname === "/3/tv/523/similar")
      return Response.json({ results: [{ ...show, id: 524 }] });
    expect(url.pathname).toBe("/3/search/tv");
    return Response.json({ results: [show, { ...show, adult: true }] });
  });
  expect((await searchMovies("Dawn", "Trending", 1, "en-US", "", true)).results).toMatchObject([
    { ref: "tmdb-tv-523", title: "Dawn", year: 2020 },
  ]);
  expect(await movieDetails("tv-523")).toMatchObject({ source_id: "tv-523", title: "Dawn" });
  expect(await movieNames(523)).toMatchObject({ primary: "Other" });
  expect(await movieNames("tv-523")).toMatchObject({ primary: "Dawn", secondary: "Şafak" });
  expect(await extraDetails("tv-523", "en-US")).toMatchObject({ seasons: 3, episodes: 36 });
  expect(await similarFilms("tv-523")).toMatchObject([{ ref: "tmdb-tv-524" }]);
});
