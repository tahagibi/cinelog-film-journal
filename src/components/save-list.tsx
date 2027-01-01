import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import type { FilmLite } from "@/lib/types";
import { Button } from "./ui/button";

type List = { name: string; films: FilmLite[] };
function copyName(source: List, names: string[], author: string, locale: string) {
  const name = source.name.trim().slice(0, 36);
  const unique = new Set(names.map((n) => n.toLocaleLowerCase(locale)));
  if (!unique.has(name.toLocaleLowerCase(locale))) return name;
  for (let i = 1; ; i++) {
    const suffix = " · @" + author.slice(0, 15) + (i === 1 ? "" : " " + i);
    const candidate = name.slice(0, 36 - suffix.length) + suffix;
    if (!unique.has(candidate.toLocaleLowerCase(locale))) return candidate;
  }
}
export function SaveList({ list, author }: { list: List; author: string }) {
  const { prefs, update } = useLibrary();
  const { lang } = useLang();
  const tr = lang === "tr";
  const already = prefs.lists.some(
    (l) =>
      !(prefs.showcase?.chosen ?? []).includes("list:" + l.name) &&
      l.films.length === list.films.length &&
      l.films.every((f, i) => f.ref === list.films[i]?.ref) &&
      (l.name === list.name.trim().slice(0, 36) || l.name.includes(" · @" + author.slice(0, 15))),
  );
  if (!list.films.length) return null;
  const Icon = already ? BookmarkCheck : Bookmark;
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={already}
      className="ml-auto rounded-full"
      onClick={() => {
        if (
          update((current) => {
            const name = copyName(
              list,
              [
                ...current.lists.map((l) => l.name),
                ...(current.showcase?.chosen ?? []).map((k) => k.slice(5)),
              ],
              author,
              lang,
            );
            return {
              lists: [
                {
                  name,
                  films: list.films.map(({ ref, title, year, posterUrl, tmdbRef }) => ({
                    ref,
                    title,
                    year,
                    posterUrl,
                    ...(tmdbRef ? { tmdbRef } : {}),
                  })),
                },
                ...current.lists,
              ],
            };
          })
        )
          toast.success(
            tr
              ? "Özel kopya Profil → Listeler’e kaydedildi."
              : "Private copy saved to Profile → Lists.",
          );
      }}
    >
      <Icon className="size-4" />
      {already ? (tr ? "Kaydedildi" : "Saved") : tr ? "Kopyasını kaydet" : "Save a copy"}
    </Button>
  );
}
