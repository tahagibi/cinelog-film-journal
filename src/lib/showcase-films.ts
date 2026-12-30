import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Showcase } from "./text-posts.functions";
export async function showcaseFilms(
  db: SupabaseClient<Database>,
  profile: Pick<Showcase, "favorites" | "lists">,
) {
  const ids = [...new Set([...profile.favorites, ...profile.lists.flatMap((l) => l.films)])];
  const map = new Map<string, import("./types").FilmLite>();
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await db
      .from("films")
      .select("id,title,year,poster_url")
      .eq("source", "tmdb")
      .in("id", ids.slice(i, i + 80));
    if (error) throw Error("Films unavailable");
    for (const f of data)
      map.set(f.id, { ref: f.id, title: f.title, year: f.year, posterUrl: f.poster_url });
  }
  function films(refs: string[]) {
    return refs.flatMap((ref) => map.get(ref) ?? []);
  }
  return {
    favorites: films(profile.favorites),
    lists: profile.lists.map((l) => ({ name: l.name, films: films(l.films) })),
  };
}
