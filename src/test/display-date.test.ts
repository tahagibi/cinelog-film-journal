import { expect, it } from "vitest";
import { displayDate, localDate, dateKey } from "@/lib/display-date";
it("keeps diary dates in local time across a leap day", () => {
  expect(dateKey(localDate("2024-02-29"))).toBe("2024-02-29");
  expect(displayDate("2024-02-29", true, "full")).toBe("29 Şub 2024");
});
it("labels today and yesterday across the year boundary", () => {
  const now = new Date(2027, 0, 1, 10);
  expect(displayDate("2027-01-01", true, "short", now)).toBe("Bugün");
  expect(displayDate("2026-12-31", false, "short", now)).toBe("Yesterday");
  expect(displayDate("2026-12-30", true, "short", now)).toBe("30 Ara 2026");
  expect(displayDate(new Date(2027, 0, 1, 8, 35), true, "time", now)).toBe("Bugün · 08:35");
});
