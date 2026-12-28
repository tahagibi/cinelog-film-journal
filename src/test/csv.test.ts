import { expect, it } from "vitest";
import { filmCsv, parseFilmCsv } from "@/lib/film-csv";
import type { VaultEntry } from "@/lib/api";
it("reads IMDb and normalizes ten-point ratings", () => {
  expect(
    parseFilmCsv('Title,Year,Your Rating,Date Rated\r\n"Once, Again",2000,9,2022-01-01').items,
  ).toEqual([{ title: "Once, Again", year: 2000, rating: 4.5, date: "2022-01-01" }]);
});
it("parses Letterboxd rows and skips duplicates and invalid calendar days", () => {
  expect(
    parseFilmCsv(
      "Name,Year,Rating,Watched Date\nA,2020,4,2020-05-10\nA,2020,4,2020-05-11\nB,1990,5,2021-02-29",
    ).skipped,
  ).toBe(2);
});
it("escapes spreadsheet formulas and round trips quoted film names", () => {
  const row = (title: string) =>
    ({ film: { title, year: 2004 }, watchedOn: "2022-02-02", rating: 3.5 }) as VaultEntry;
  const csv = filmCsv([row('He said "Hello"'), row("=1+1")], false);
  expect(csv).toContain("'=1+1");
  expect(parseFilmCsv(csv).items[0]?.title).toBe('He said "Hello"');
});
