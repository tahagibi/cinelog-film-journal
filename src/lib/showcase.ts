import type { Preferences } from "@/hooks/use-library";
import type { ProfileChanges } from "./text-posts.functions";

export const profileFields = ["cover", "favorites", "pins"] as const;
export function publicLists(p: Preferences) {
  return p.lists.filter((l) => p.showcase?.chosen.includes("list:" + l.name));
}
export function profileChanges(p: Preferences): ProfileChanges {
  const fields = p.profileFields ?? [];
  const lists = publicLists(p);
  const names = fields.filter((k) => k.startsWith("list:")).map((k) => k.slice(5));
  return {
    ...(fields.includes("cover") ? { cover: p.cover } : {}),
    ...(fields.includes("favorites") ? { favorites: p.favorites.map((f) => f.ref) } : {}),
    ...(fields.includes("pins") ? { pins: p.pins } : {}),
    ...(names.length
      ? {
          lists: lists
            .filter((l) => names.includes(l.name))
            .map((l) => ({ name: l.name, films: l.films.map((f) => f.ref) })),
          remove: names.filter((n) => !lists.some((l) => l.name === n)),
        }
      : {}),
    ...(p.initialProfile ? { initial: true } : {}),
  };
}
export function queueProfile(
  current: Preferences,
  next: Preferences,
  changes: Partial<Preferences>,
  rename?: { from: string; to: string },
) {
  if ("pendingShowcase" in changes || "autoSync" in changes) return;
  if ("showcase" in changes && "lists" in changes) {
    // A cloud download already represents an account update.
    next.pendingShowcase = null;
    next.profileFields = [];
    next.profileStarted = true;
    return;
  }
  if (changes.lists && next.showcase) {
    const selected = next.showcase.chosen
      .filter((k) => k.startsWith("list:"))
      .map((k) => (rename && k === "list:" + rename.from ? "list:" + rename.to : k));
    next.showcase = {
      ...next.showcase,
      chosen: selected.filter((k) => next.lists.some((l) => "list:" + l.name === k)),
    };
  }
  const fields = new Set(current.profileFields);
  const dirty = profileFields.filter((k) => k in changes);
  if (changes.lists || "showcase" in changes) {
    const before = publicLists(current),
      after = publicLists(next);
    for (const name of new Set([...before, ...after].map((l) => l.name))) {
      const refs = (lists: typeof before) =>
        lists.find((l) => l.name === name)?.films.map((f) => f.ref);
      if (JSON.stringify(refs(before)) !== JSON.stringify(refs(after))) fields.add("list:" + name);
    }
  }
  if (!dirty.length && !changes.lists && !("showcase" in changes)) return;
  for (const k of dirty) fields.add(k);
  if (!fields.size) return;
  next.profileFields = [...fields];
  next.pendingShowcase = crypto.randomUUID();
  next.initialProfile = false;
}
