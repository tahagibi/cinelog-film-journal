import type { VaultEntry } from "./api";
// React Query returns immutable snapshots. Drop the lookup with the last reference to the snapshot.
const snapshots = new WeakMap<readonly VaultEntry[], ReadonlySet<string>>();
export function watchedIndex(rows: readonly VaultEntry[]) {
  const cached = snapshots.get(rows);
  if (cached) return cached;
  const index = new Set<string>();
  for (const { film } of rows) {
    index.add(film.ref);
    if (film.tmdbRef) index.add(film.tmdbRef);
  }
  snapshots.set(rows, index);
  return index as ReadonlySet<string>;
}
