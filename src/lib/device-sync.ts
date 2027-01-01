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
  "cover",
  "showcase",
] as const;
export type LibraryData = Pick<
  Preferences,
  Exclude<(typeof syncedKeys)[number], "cover" | "showcase">
> & { cover?: string | undefined; showcase?: Preferences["showcase"] };
export function libraryData(p: Preferences): LibraryData {
  const film = ({ ref, title, year, posterUrl, tmdbRef }: Preferences["favorites"][number]) => ({
    ref,
    title,
    year,
    posterUrl,
    ...(tmdbRef ? { tmdbRef } : {}),
  });
  const data = Object.fromEntries(syncedKeys.map((k) => [k, p[k]])) as LibraryData;
  data.lists = p.lists.map(({ name, films }) => ({ name, films: films.map(film) }));
  data.favorites = p.favorites.map(film);
  return data;
}
export type CloudCopy = { version: string; data: LibraryData | null };
export function cloudJSON(data: LibraryData) {
  return JSON.stringify(
    Object.fromEntries(
      syncedKeys.map((k) => [
        k,
        k === "showcase" ? (data[k] ?? null) : k === "cover" ? (data[k] ?? "") : data[k],
      ]),
    ),
  );
}
export function normalizedBase(value: string | null) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && Array.isArray(parsed.lists) ? cloudJSON(parsed) : null;
  } catch {
    return null;
  }
}
export function pendingFields(local: string, base: string | null, empty: string) {
  const current = JSON.parse(local);
  const previous = JSON.parse(base ?? empty);
  return syncedKeys.filter((key) => JSON.stringify(current[key]) !== JSON.stringify(previous[key]));
}
export function syncPlan(
  local: string,
  base: string | null,
  remote: CloudCopy | null,
  empty?: string,
) {
  if (remote && !remote.data) return "conflict";
  const current = remote ? cloudJSON(remote.data!) : null;
  if (current === local) return "same";
  // Never silently replace a full account backup after partial storage loss.
  if (local === empty) {
    if (!remote) return "idle";
    if (base && base !== empty) return "conflict";
    return "download";
  }
  if (base === null) {
    return remote ? "conflict" : "upload";
  }
  if (local === base && remote) return "download";
  if (current === base) {
    if (empty && current && hasContent(current) && !hasContent(local)) return "conflict";
    return "upload";
  }
  return "conflict";
}

function hasContent(json: string) {
  const data: LibraryData = JSON.parse(json);
  return Boolean(
    data.lists.length ||
    data.favorites.length ||
    data.saved.length ||
    data.pins.length ||
    data.cover ||
    Object.keys(data.goals).length ||
    Object.keys(data.rewatches).length,
  );
}
