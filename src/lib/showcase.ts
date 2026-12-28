import type { Preferences } from "@/hooks/use-library";
import type { Showcase } from "./text-posts.functions";
export function showcaseData(prefs: Preferences, chosen: string[], autoKey: string): Showcase {
  return {
    autoKey,
    cover: chosen.includes("cover") ? prefs.cover : "",
    favorites: chosen.includes("favorites") ? prefs.favorites.map((f) => f.ref) : [],
    pins: chosen.includes("pins") ? prefs.pins : [],
    lists: prefs.lists
      .filter((l) => chosen.includes("list:" + l.name))
      .map((l) => ({ name: l.name, films: l.films.map((f) => f.ref) })),
  };
}
