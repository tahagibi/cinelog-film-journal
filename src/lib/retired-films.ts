import type { Preferences } from "@/hooks/use-library";

// Match only the ten seed UUIDs. Real releases may share a title with a seed.
export const retiredFilm = (ref: string) =>
  /^f0000000-0000-4000-8000-0000000000(0[1-9]|10)$/i.test(ref);

export function cleanLibrary(p: Preferences): Preferences {
  const keep = ({ ref }: { ref: string }) => !retiredFilm(ref);
  return {
    ...p,
    favorites: p.favorites.filter(keep),
    recent: p.recent.filter(keep),
    lists: p.lists.map((list) => ({ ...list, films: list.films.filter(keep) })),
    dismissed: p.dismissed.filter((id) => !retiredFilm(id)),
    rewatches: Object.fromEntries(Object.entries(p.rewatches).filter(([id]) => !retiredFilm(id))),
  };
}
