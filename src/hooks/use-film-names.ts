import { createContext, useContext, useEffect, useState, type RefObject } from "react";
import type { FilmNames, titleLoader } from "@/lib/film-names";
export const TitleContext = createContext<ReturnType<typeof titleLoader> | null>(null);
export function useFilmNames(id: string | undefined, ref: RefObject<HTMLElement | null>) {
  const load = useContext(TitleContext);
  const [result, set] = useState<{ id: string; names: FilmNames }>();
  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      !load ||
      !id ||
      !/^(?:tmdb-(?:tv-)?\d{1,10}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i.test(id)
    )
      return;
    let active = true;
    let observer: IntersectionObserver | undefined;
    const start = () => {
      observer?.disconnect();
      void load(id).then((names) => {
        if (active && names) set({ id, names });
      });
    };
    if (typeof IntersectionObserver === "undefined") start();
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) start();
        },
        { rootMargin: "180px" },
      );
      observer.observe(node);
    }
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [id, load, ref]);
  return result?.id === id ? result?.names : null;
}
