import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasTaste, buildTaste, recommend, HIGH_RATING, type RatedFilm } from "./recommend";
import {
  discoverMovies,
  genreIdByName,
  movieDetails,
  searchMovies,
  tmdbConfigured,
  trendingMovies,
} from "./tmdb.server";
import { rowToFilm, type Film, type FilmLite, type Recommendation } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TMDB_REF = /^tmdb-(\d{1,10})$/;
const refSchema = z.object({ ref: z.string().min(1).max(60) });

const lite = (f: Film): FilmLite => ({ ref: f.ref, title: f.title, year: f.year, posterUrl: f.posterUrl });

export type FilmSearch = {
  /** "tmdb": live results. "catalogue": the shared catalogue, used until TMDB is connected or when it fails. */
  mode: "tmdb" | "catalogue";
  tmdbFailed: boolean;
  results: FilmLite[];
};

export const searchFilms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().min(1).max(100) }).parse(d))
  .handler(async ({ data, context }): Promise<FilmSearch> => {
    let tmdbFailed = false;
    if (tmdbConfigured()) {
      try {
        return { mode: "tmdb", tmdbFailed, results: (await searchMovies(data.q)).map(lite) };
      } catch {
        tmdbFailed = true;
      }
    }
    const pattern = `%${data.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const { data: rows, error } = await context.supabase
      .from("films")
      .select("*")
      .ilike("title", pattern)
      .order("title")
      .limit(18);
    if (error) throw new Error("Search is unavailable right now.");
    return { mode: "catalogue", tmdbFailed, results: rows.map((r) => lite(rowToFilm(r))) };
  });

export const getFilm = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => refSchema.parse(d))
  .handler(async ({ data, context }): Promise<Film | null> => {
    if (UUID.test(data.ref)) {
      const { data: row } = await context.supabase.from("films").select("*").eq("id", data.ref).maybeSingle();
      return row ? rowToFilm(row) : null;
    }
    const m = TMDB_REF.exec(data.ref);
    if (!m) return null;
    const { data: row } = await context.supabase
      .from("films")
      .select("*")
      .eq("source", "tmdb")
      .eq("source_id", m[1]!)
      .maybeSingle();
    if (row) return rowToFilm(row);
    if (!tmdbConfigured()) return null;
    const d = await movieDetails(Number(m[1]));
    return {
      id: null,
      ref: data.ref,
      title: d.title,
      year: d.year,
      posterUrl: d.poster_url,
      overview: d.overview,
      runtime: d.runtime,
      genres: d.genres,
      directors: d.directors,
      cast: d.cast_names,
    };
  });

/** Puts the picked film in the shared catalogue (once) and returns its catalogue id. */
export const ensureFilm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => refSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    if (UUID.test(data.ref)) {
      const { data: row } = await context.supabase.from("films").select("id").eq("id", data.ref).maybeSingle();
      if (!row) throw new Error("That film is not in the catalogue.");
      return { id: row.id };
    }
    const m = TMDB_REF.exec(data.ref);
    if (!m) throw new Error("Unknown film.");
    const { data: existing } = await context.supabase
      .from("films")
      .select("id")
      .eq("source", "tmdb")
      .eq("source_id", m[1]!)
      .maybeSingle();
    if (existing) return { id: existing.id };
    // The film data comes from TMDB on the server, never from the browser.
    const details = await movieDetails(Number(m[1]));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("films")
      .upsert(details, { onConflict: "source,source_id" })
      .select("id")
      .single();
    if (error || !row) {
      console.error("Could not save film", error);
      throw new Error("Could not add that film to the catalogue.");
    }
    return { id: row.id };
  });

function topKeys(map: Map<string, number>, n: number) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}

export const getRecommendations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ limit: z.number().int().min(1).max(24) }).parse(d))
  .handler(async ({ data, context }): Promise<{ personalised: boolean; items: Recommendation[] }> => {
    const { supabase, userId } = context;
    const [{ data: vault, error: vaultError }, { data: catalogue, error: catError }] = await Promise.all([
      supabase.from("user_films").select("rating, watched, film:films(*)").eq("user_id", userId).limit(1000),
      supabase.from("films").select("*").order("created_at", { ascending: false }).limit(400),
    ]);
    if (vaultError || catError) throw new Error("Recommendations are unavailable right now.");

    const seen = new Set<string>();
    const rated: RatedFilm[] = [];
    const personIds = new Map<string, number>();
    for (const v of vault) {
      if (!v.film) continue;
      if (v.watched) {
        seen.add(v.film.id);
        if (v.film.source === "tmdb") seen.add(`tmdb-${v.film.source_id}`);
      }
      if (v.rating !== null && Number(v.rating) >= HIGH_RATING) {
        rated.push({
          rating: Number(v.rating),
          genres: v.film.genres,
          directors: v.film.directors,
          cast: v.film.cast_names,
        });
        v.film.directors.forEach((n, i) => {
          const id = v.film?.director_ids[i];
          if (id) personIds.set(n, id);
        });
        v.film.cast_names.forEach((n, i) => {
          const id = v.film?.cast_ids[i];
          if (id) personIds.set(n, id);
        });
      }
    }

    const candidates = new Map<string, Film>();
    const inCatalogue = new Set<string>();
    for (const row of catalogue) {
      candidates.set(row.id, rowToFilm(row));
      if (row.source === "tmdb") inCatalogue.add(`tmdb-${row.source_id}`);
    }

    const taste = buildTaste(rated);
    const personalised = hasTaste(taste);

    if (tmdbConfigured()) {
      try {
        if (personalised) {
          const jobs: Promise<void>[] = [];
          const add = (films: Film[], extra: Partial<Pick<Film, "directors" | "cast">>) => {
            for (const f of films) {
              if (inCatalogue.has(f.ref)) continue;
              const prev = candidates.get(f.ref);
              candidates.set(f.ref, {
                ...f,
                directors: [...(prev?.directors ?? []), ...(extra.directors ?? [])],
                cast: [...(prev?.cast ?? []), ...(extra.cast ?? [])],
              });
            }
          };
          for (const g of topKeys(taste.genres, 2)) {
            const id = genreIdByName(g);
            if (id) jobs.push(discoverMovies({ with_genres: String(id) }).then((r) => add(r, {})));
          }
          for (const d of topKeys(taste.directors, 2)) {
            const id = personIds.get(d);
            if (id) jobs.push(discoverMovies({ with_crew: String(id) }).then((r) => add(r, { directors: [d] })));
          }
          for (const c of topKeys(taste.cast, 2)) {
            const id = personIds.get(c);
            if (id) jobs.push(discoverMovies({ with_cast: String(id) }).then((r) => add(r, { cast: [c] })));
          }
          await Promise.all(jobs);
        } else {
          const trending = (await trendingMovies()).filter((f) => !seen.has(f.ref) && !inCatalogue.has(f.ref));
          return {
            personalised,
            items: trending.slice(0, data.limit).map((f) => ({ ...lite(f), match: null, reason: null })),
          };
        }
      } catch {
        // TMDB is down: fall back to the shared catalogue alone.
      }
    }

    if (!personalised) {
      const items = [...candidates.values()]
        .filter((f) => !seen.has(f.ref))
        .slice(0, data.limit)
        .map((f) => ({ ...lite(f), match: null, reason: null }));
      return { personalised, items };
    }

    const scored = recommend(rated, [...candidates.values()], seen, data.limit);
    return {
      personalised,
      items: scored.map((s) => ({ ...lite(s.film), match: s.match, reason: s.reason })),
    };
  });
