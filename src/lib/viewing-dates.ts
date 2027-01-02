import { dateKey } from "./display-date";
import type { Preferences } from "@/hooks/use-library";
export function validViewingDay(day: string, today = dateKey(new Date())) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today || day < "0001-01-01") return false;
  const ms = Date.parse(day + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
}
export function datesFor(first: string | null | undefined, dates: string[] = []) {
  const today = dateKey(new Date());
  return dates.filter((day) => validViewingDay(day, today) && (!first || day >= first));
}
export function replaceDates(id: string, dates: string[] = []) {
  return (current: Preferences) => {
    const rewatches = { ...current.rewatches };
    if (dates.length) rewatches[id] = dates;
    else delete rewatches[id];
    return { rewatches };
  };
}
