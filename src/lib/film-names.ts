export type FilmNames = {
  original?: string;
  primary: string;
  secondary: string | null;
  posterUrl: string | null;
};
export function pairTitles(
  english: string,
  turkish: string | undefined,
  original: string | undefined,
  posterUrl: string | null,
): FilmNames {
  const primary = english.trim() || original?.trim() || turkish?.trim() || "";
  const second = turkish?.trim() || original?.trim() || "";
  const normalize = (value: string) =>
    value
      .normalize("NFC")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .replace(/i\u0307/g, "i");
  return {
    ...(original?.trim() ? { original: original.trim() } : {}),
    primary,
    secondary: second && normalize(second) !== normalize(primary) ? second : null,
    posterUrl,
  };
}

// Deduplicate poster and title requests, including cards repeated across screens.
export function titleLoader(fetchBatch: (refs: string[]) => Promise<Record<string, FilmNames>>) {
  const pending = new Map<string, ((names: FilmNames | null) => void)[]>();
  const cache = new Map<string, FilmNames>();
  let running = false;
  async function flush() {
    while (pending.size) {
      const refs = Array.from(pending.keys()).slice(0, 6);
      const items = await fetchBatch(refs).catch((): Record<string, FilmNames> => ({}));
      for (const ref of refs) {
        const item = items[ref] ?? null;
        if (item) {
          cache.set(ref, item);
          if (cache.size > 1000) cache.delete(cache.keys().next().value!);
        }
        pending.get(ref)?.forEach((resolve) => resolve(item));
        pending.delete(ref);
      }
    }
    running = false;
  }
  return (ref: string) => {
    const item = cache.get(ref);
    if (item) return Promise.resolve(item);
    return new Promise<FilmNames | null>((resolve) => {
      const group = pending.get(ref);
      if (group) group.push(resolve);
      else pending.set(ref, [resolve]);
      if (!running) {
        running = true;
        setTimeout(() => void flush(), 20);
      }
    });
  };
}
