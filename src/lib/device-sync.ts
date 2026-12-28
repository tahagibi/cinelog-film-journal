import type { Preferences } from "@/hooks/use-library";
export const syncedKeys = [
  "lists",
  "favorites",
  "pins",
  "saved",
  "rewatches",
  "goals",
  "disabledEvents",
  "dismissed",
  "hiddenReviews",
  "large",
  "motion",
  "hideWatched",
  "muted",
] as const;
export type LibraryData = Pick<Preferences, (typeof syncedKeys)[number]>;
export function libraryData(p: Preferences): LibraryData {
  const film = ({ ref, title, year, posterUrl }: Preferences["favorites"][number]) => ({
    ref,
    title,
    year,
    posterUrl,
  });
  const data = Object.fromEntries(syncedKeys.map((k) => [k, p[k]])) as LibraryData;
  data.lists = p.lists.map(({ name, films }) => ({ name, films: films.map(film) }));
  data.favorites = p.favorites.map(film);
  return data;
}
export type CloudCopy = { version: string; data: LibraryData | null };
export function syncPlan(local: string, base: string | null, remote: CloudCopy | null) {
  if (remote && !remote.data) return "conflict";
  const current = remote
    ? JSON.stringify(Object.fromEntries(syncedKeys.map((k) => [k, remote.data![k]])))
    : null;
  if (current === local) return "same";
  if (base === null) return remote ? "conflict" : "upload";
  if (local === base && remote) return "download";
  if (current === base) return "upload";
  return "conflict";
}
