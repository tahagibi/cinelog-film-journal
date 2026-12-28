import { cleanLibrary } from "@/lib/retired-films";
import { useEffect, useSyncExternalStore, useMemo } from "react";
import { toast } from "sonner";
import { useMe } from "./use-me";
import { useLang } from "@/lib/i18n";
import type { FilmLite } from "@/lib/types";

export type Preferences = {
  showcase?: { key: string; chosen: string[] } | null;
  pendingShowcase?: string | null;
  autoSync: boolean;
  lists: { name: string; films: FilmLite[] }[];
  favorites: FilmLite[];
  saved: string[];
  pins: string[];
  history: string[];
  muted: string[];
  requested: Record<string, string>;
  goals: Record<string, number>;
  rewatches: Record<string, string[]>;
  recent: FilmLite[];
  dismissed: string[];
  hiddenReviews: string[];
  disabledEvents: string[];
  readEvents: string[];
  cover: string;
  hideWatched: boolean;
  large: boolean;
  motion: boolean;
};
const initial: Preferences = {
  autoSync: false,
  lists: [],
  favorites: [],
  saved: [],
  pins: [],
  history: [],
  muted: [],
  requested: {},
  goals: {},
  rewatches: {},
  recent: [],
  dismissed: [],
  hiddenReviews: [],
  disabledEvents: [],
  readEvents: [],
  cover: "",
  hideWatched: false,
  large: false,
  motion: false,
};
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("journal", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("journal", notify);
  };
}
export function useLibrary() {
  const { userId } = useMe();
  const { lang } = useLang();
  const key = "cinelog-v1:" + userId;
  function snapshot() {
    try {
      return userId ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const prefs = useMemo<Preferences>(() => {
    try {
      return cleanLibrary({ ...initial, ...JSON.parse(raw ?? "{}") });
    } catch {
      return initial;
    }
  }, [raw]);
  useEffect(() => {
    if (!raw?.includes("f0000000-0000-4000-8000-")) return;
    try {
      const stored = JSON.parse(raw);
      const cleaned = cleanLibrary({ ...initial, ...stored });
      if (
        JSON.stringify({ ...initial, ...stored }) !== JSON.stringify(cleaned) &&
        localStorage.getItem(key) === raw
      ) {
        localStorage.setItem(key, JSON.stringify(cleaned));
        window.dispatchEvent(new Event("journal"));
      }
    } catch {
      /* Read-only storage still uses the filtered view. */
    }
  }, [key, raw]);
  function update(
    patch: Partial<Preferences> | ((current: Preferences) => Partial<Preferences>),
    rename?: { from: string; to: string },
  ) {
    if (!userId) return false;
    try {
      const current = cleanLibrary({ ...initial, ...JSON.parse(snapshot() ?? "{}") });
      const changes = typeof patch === "function" ? patch(current) : patch;
      const next = cleanLibrary({ ...current, ...changes });
      if ("showcase" in changes) next.pendingShowcase = null;
      else if (next.showcase) {
        const chosen = next.showcase.chosen;
        if (changes.lists) {
          next.showcase = {
            ...next.showcase,
            chosen: chosen.flatMap((key) => {
              if (!key.startsWith("list:")) return [key];
              const list = current.lists.find((l) => "list:" + l.name === key);
              const match = next.lists.find(
                (l) =>
                  l.name === list?.name ||
                  (rename && rename.from === list?.name && l.name === rename.to),
              );
              return match ? ["list:" + match.name] : [];
            }),
          };
        }
        if (chosen.some((k) => (k.startsWith("list:") ? !!changes.lists : k in changes)))
          next.pendingShowcase = crypto.randomUUID();
      }
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("journal"));
      return true;
    } catch {
      toast.error(lang === "tr" ? "Bu cihazda kaydedilemedi." : "Could not save on this device.");
      return false;
    }
  }
  return { prefs, update };
}
