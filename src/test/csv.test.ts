import { expect, it } from "vitest";
import { filmCsv, parseFilmCsv } from "@/lib/film-csv";
import type { VaultEntry } from "@/lib/api";
it("reads IMDb and normalizes ten-point ratings", () => {
  expect(
    parseFilmCsv('Title,Year,Your Rating,Date Rated\r\n"Once, Again",2000,9,2022-01-01').items,
  ).toEqual([{ title: "Once, Again", year: 2000, rating: 4.5, date: "2022-01-01" }]);
});
it("preserves dated rewatches and skips invalid calendar days", () => {
  expect(
    parseFilmCsv(
      "Name,Year,Rating,Watched Date\nA,2020,4,2020-05-10\nA,2020,4,2020-05-11\nB,1990,5,2021-02-29",
    ).skipped,
  ).toBe(1);
});
it("escapes spreadsheet formulas and round trips quoted film names", () => {
  const row = (title: string) =>
    ({ film: { title, year: 2004 }, watchedOn: "2022-02-02", rating: 3.5 }) as VaultEntry;
  const csv = filmCsv([row('He said "Hello"'), row("=1+1")], false);
  expect(csv).toContain("'=1+1");
  expect(parseFilmCsv(csv).items[0]?.title).toBe('He said "Hello"');
});
it("preserves escaped titles, IDs, repeated screenings and media type", () => {
  const row = {
    film: { ref: "f", tmdbRef: "tmdb-tv-5", title: "-" + "a".repeat(101), year: 2020 },
    watchedOn: "2022-01-01",
    rating: 4,
  } as VaultEntry;
  const imported = parseFilmCsv(
    filmCsv([row, { ...row, film: { ...row.film, ref: "g", tmdbRef: "tmdb-6" } }], false, {
      f: ["2022-01-01", "2022-01-03"],
    }),
  );
  expect(imported.items).toHaveLength(4);
  expect(imported.items[0]).toMatchObject({
    title: row.film.title,
    series: true,
    tmdbRef: "tmdb-tv-5",
  });
  expect(imported.items[1]?.occurrence).toBe(2);
});
it("understands uppercase Turkish headers", () =>
  expect(parseFilmCsv("BAŞLIK;YIL;PUAN;İZLEME TARİHİ\nA;2020;4;2022-01-01").items[0]?.date).toBe(
    "2022-01-01",
  ));
