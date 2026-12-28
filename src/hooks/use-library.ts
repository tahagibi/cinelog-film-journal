import { useSyncExternalStore, useMemo } from "react";
import { toast } from "sonner";
import { useMe } from "./use-me";
import { useLang } from "@/lib/i18n";
import type { FilmLite } from "@/lib/types";

export type Preferences = {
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
      return { ...initial, ...JSON.parse(raw ?? "{}") };
    } catch {
      return initial;
    }
  }, [raw]);
  function update(patch: Partial<Preferences> | ((current: Preferences) => Partial<Preferences>)) {
    if (!userId) return false;
    try {
      const current: Preferences = { ...initial, ...JSON.parse(snapshot() ?? "{}") };
      const changes = typeof patch === "function" ? patch(current) : patch;
      localStorage.setItem(key, JSON.stringify({ ...current, ...changes }));
      window.dispatchEvent(new Event("journal"));
      return true;
    } catch {
      toast.error(lang === "tr" ? "Bu cihazda kaydedilemedi." : "Could not save on this device.");
      return false;
    }
  }
  return { prefs, update };
}
