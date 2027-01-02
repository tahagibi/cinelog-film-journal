import { closeMatch } from "./journal";
import { createServerFn } from "@tanstack/react-start";
import { TMDB_GENRES, categories, cataloguePicks, type PickFilm } from "./discovery";
import { z } from "zod";

import { requireSupabaseAuth } from "./member-middleware";
import {
  weeklyPicks,
  hasTaste,
  buildTaste,
  recommend,
  HIGH_RATING,
  type RatedFilm,
} from "./recommend";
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
const TMDB_REF = /^tmdb-((?:tv-)?\d{1,10})$/;
const refSchema = z.object({ ref: z.string().min(1).max(60) });

const lite = (f: Film): FilmLite => ({
  ref: f.ref,
  title: f.title,
  year: f.year,
  posterUrl: f.posterUrl,
});

export type FilmSearch = { mode: "tmdb" | "catalogue"; more: boolean; results: PickFilm[] };
export const searchFilms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        q: z.string().trim().max(2000),
        category: z.enum(categories),
        series: z.boolean().optional(),
        genre: z
          .string()
          .refine((g) => !g || Object.values(TMDB_GENRES).includes(g))
          .optional(),
        language: z.enum(["en-US", "tr-TR"]).optional(),
        page: z.number().int().min(1).max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<FilmSearch> => {
    const { q, category, page } = data;
    if (tmdbConfigured()) {
      try {
        return {
          mode: "tmdb",
          ...(await searchMovies(q, category, page, "en-US", data.genre, data.series)),
        };
      } catch {
        if (page > 1) throw new Error("Search failed.");
      }
    }
    if (!q && (category === "Coming soon" || category === "Now playing"))
      return { mode: "catalogue", more: false, results: [] };
    const start = (page - 1) * 30;
    let films = context.supabase
      .from("films")
      .select("id,title,year,poster_url,genres")
      .eq("source", "tmdb")
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, start + 30);
    films = data.series ? films.like("source_id", "tv-%") : films.not("source_id", "like", "tv-%");
    if (data.genre) films = films.contains("genres", [data.genre]);
    if (q) films = films.ilike("title", "%" + q.replace(/[%_\\]/g, (c) => "\\" + c) + "%");
    const [rows, reviews] = await Promise.all([
      films,
      context.supabase
        .from("reviews")
        .select("film_id,rating,created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
    ]);
    if (rows.error || reviews.error) throw new Error("Search failed.");
    let matches = rows.data.slice(0, 30);
    const more = rows.data.length > 30;
    if (q && !matches.length && page === 1) {
      const { data: near } = await context.supabase
        .from("films")
        .select("id,title,year,poster_url,genres")
        .eq("source", "tmdb")
        .filter("source_id", data.series ? "like" : "not.like", "tv-%")
        .limit(400);
      matches = (near ?? [])
        .filter((f) => (!data.genre || f.genres.includes(data.genre)) && closeMatch(f.title, q))
        .slice(0, 30);
    }
    const picks = cataloguePicks(
      matches.map((f) => ({
        ref: f.id,
        title: f.title,
        year: f.year,
        posterUrl: f.poster_url,
        genres: f.genres,
      })),
      reviews.data,
      category,
      Date.now(),
    );
    return { mode: "catalogue", more, results: picks };
  });

export const getFilm = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => refSchema.parse(d))
  .handler(async ({ data, context }): Promise<Film | null> => {
    if (UUID.test(data.ref)) {
      const { data: row } = await context.supabase
        .from("films")
        .select("*")
        .eq("source", "tmdb")
        .eq("id", data.ref)
        .maybeSingle();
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
    const d = await movieDetails(m[1]!);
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
  .validator((d) => refSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    if (UUID.test(data.ref)) {
      const { data: row } = await context.supabase
        .from("films")
        .select("id")
        .eq("source", "tmdb")
        .eq("id", data.ref)
        .maybeSingle();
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
    const details = await movieDetails(m[1]!);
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
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

export const getRecommendations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ limit: z.number().int().min(1).max(24) }).parse(d))
  .handler(
    async ({ data, context }): Promise<{ personalised: boolean; items: Recommendation[] }> => {
      const { supabase, userId } = context;
      async function history() {
        const result = [];
        for (let start = 0; ; start += 500) {
          const { data: batch, error } = await supabase
            .from("user_films")
            .select(
              "rating, watched, film:films(id,title,source,source_id,genres,directors,cast_names,director_ids,cast_ids)",
            )
            .eq("user_id", userId)
            .eq("watched", true)
            .order("film_id")
            .range(start, start + 499);
          if (error) throw Error("Recommendations are unavailable right now.");
          result.push(...batch);
          if (batch.length < 500) return result;
        }
      }
      const [vault, { data: catalogue, error: catError }] = await Promise.all([
        history(),
        supabase
          .from("films")
          .select("*")
          .eq("source", "tmdb")
          .order("created_at", { ascending: false })
          .limit(400),
      ]);
      if (catError) throw Error("Recommendations are unavailable right now.");
      const seen = new Set<string>();
      const rated: RatedFilm[] = [];
      const personIds = new Map<string, number>();
      for (const v of vault) {
        if (!v.film || v.film.source === "sample") continue;
        if (v.watched) {
          seen.add(v.film.id);
          if (v.film.source === "tmdb") seen.add(`tmdb-${v.film.source_id}`);
        }
        if (v.rating !== null && Number(v.rating) >= HIGH_RATING) {
          rated.push({
            title: v.film.title,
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
              if (id)
                jobs.push(discoverMovies({ with_genres: String(id) }).then((r) => add(r, {})));
            }
            for (const d of topKeys(taste.directors, 2)) {
              const id = personIds.get(d);
              if (id)
                jobs.push(
                  discoverMovies({ with_crew: String(id) }).then((r) => add(r, { directors: [d] })),
                );
            }
            for (const c of topKeys(taste.cast, 2)) {
              const id = personIds.get(c);
              if (id)
                jobs.push(
                  discoverMovies({ with_cast: String(id) }).then((r) => add(r, { cast: [c] })),
                );
            }
            await Promise.all(jobs);
          } else {
            const trending = weeklyPicks(await trendingMovies(), seen, data.limit);
            if (trending.length)
              return {
                personalised,
                items: trending.map(({ film, weeklyRank }) => ({
                  ...lite(film),
                  match: null,
                  reason: null,
                  weeklyRank,
                  genres: film.genres,
                })),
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
          .map((f) => ({
            ...lite(f),
            match: null,
            reason: null,
            genres: f.genres,
            ...(f.directors[0] ? { director: f.directors[0] } : {}),
          }));
        return { personalised, items };
      }

      const scored = recommend(rated, [...candidates.values()], seen, data.limit);
      return {
        personalised,
        items: scored.map((s) => ({
          ...lite(s.film),
          match: s.match,
          reason: s.reason,
          evidence: { ...s.evidence, crewOnly: s.evidence.kind === "directors" && !s.film.id },
        })),
      };
    },
  );

const locale = z.enum(["tr-TR", "en-US"]);
export const getExtras = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => refSchema.extend({ language: locale }).parse(d))
  .handler(async ({ context, data }) => {
    const { extraDetails } = await import("./tmdb.server");
    let id = TMDB_REF.exec(data.ref)?.[1];
    if (UUID.test(data.ref)) {
      const { data: film } = await context.supabase
        .from("films")
        .select("source_id")
        .eq("source", "tmdb")
        .eq("id", data.ref)
        .maybeSingle();
      if (film) id = film.source_id;
    }
    const details =
      id && /^(?:tv-)?\d+$/.test(id) && tmdbConfigured()
        ? await extraDetails(id, data.language)
        : null;
    return { details };
  });

export const getSimilarFilms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => refSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { similarFilms } = await import("./tmdb.server");
    const direct = TMDB_REF.exec(data.ref)?.[1];
    if (!direct && !UUID.test(data.ref)) return [];
    const lookup = () =>
      context.supabase
        .from("films")
        .select("id,source_id,genres")
        .eq("source", "tmdb")
        .eq(direct ? "source_id" : "id", direct ?? data.ref)
        .maybeSingle();
    const stored = direct ? null : await lookup();
    const id = direct ?? stored?.data?.source_id;
    if (id && /^(?:tv-)?\d+$/.test(id) && tmdbConfigured()) {
      const matches = await similarFilms(id);
      if (matches.length) return matches;
    }
    const { data: film, error: lookupError } = stored ?? (await lookup());
    if (lookupError) throw Error("Could not load similar films.");
    if (!film?.genres.length) return [];
    const { data: rows, error } = await context.supabase
      .from("films")
      .select("*")
      .eq("source", "tmdb")
      .filter("source_id", film.source_id.startsWith("tv-") ? "like" : "not.like", "tv-%")
      .neq("id", film.id)
      .overlaps("genres", film.genres)
      .order("id")
      .limit(12);
    if (error) throw Error("Could not load similar films.");
    return rows.map((row) => {
      const item = lite(rowToFilm(row));
      return { ...item, trTitle: item.title };
    });
  });
export const searchArtists = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        query: z.string().trim().max(100),
        page: z.number().int().min(1).max(500),
        language: locale,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (!tmdbConfigured()) return null;
    const { findArtists } = await import("./tmdb.server");
    return findArtists(data.query, data.page, data.language);
  });
export const getArtist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id: z.number().int().positive(), language: locale }).parse(d))
  .handler(async ({ data, context }) => {
    if (!tmdbConfigured()) return null;
    const { artistDetails } = await import("./tmdb.server");
    const person = await artistDetails(data.id, data.language);
    if (!person) return null;
    const watched: string[] = [];
    for (let start = 0; ; start += 500) {
      const { data: rows, error } = await context.supabase
        .from("user_films")
        .select("film:films(source,source_id)")
        .eq("user_id", context.userId)
        .eq("watched", true)
        .order("film_id")
        .range(start, start + 499);
      if (error) throw new Error("Could not load your vault.");
      for (const row of rows)
        if (row.film?.source === "tmdb") watched.push("tmdb-" + row.film.source_id);
      if (rows.length < 500) break;
    }
    return {
      ...person,
      watched: person.films.filter((f) => watched.includes(f.ref)).map((f) => f.ref),
    };
  });

export const getFilmNames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .array(z.union([z.string().uuid(), z.string().regex(TMDB_REF)]))
      .min(1)
      .max(6)
      .parse(d),
  )
  .handler(async ({ context, data }): Promise<Record<string, import("./film-names").FilmNames>> => {
    if (!tmdbConfigured()) return {};
    const { movieNames } = await import("./tmdb.server");
    const refs = [...new Set(data)];
    const stored = refs.filter((ref) => UUID.test(ref));
    const ids = new Map<string, string>();
    if (stored.length) {
      const { data: rows } = await context.supabase
        .from("films")
        .select("id,source_id")
        .eq("source", "tmdb")
        .in("id", stored);
      for (const row of rows ?? []) ids.set(row.id, row.source_id);
    }
    const result: Record<string, import("./film-names").FilmNames> = {};
    await Promise.all(
      refs.map(async (ref) => {
        const raw = TMDB_REF.exec(ref)?.[1] ?? ids.get(ref);
        if (!raw || !/^(?:tv-)?\d{1,10}$/.test(raw)) return;
        const item = await movieNames(raw).catch(() => null);
        if (item) result[ref] = item;
      }),
    );
    return result;
  });
