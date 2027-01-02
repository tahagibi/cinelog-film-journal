import { validViewingDay } from "@/lib/viewing-dates";
import { z } from "zod";
const film = z.object({
  ref: z.string().regex(/^[\w-]+$/),
  tmdbRef: z
    .string()
    .regex(/^tmdb-(?:tv-)?\d+$/)
    .optional(),
  title: z.string(),
  year: z.number().nullable(),
  posterUrl: z
    .string()
    .regex(/^(?:https:\/\/image\.tmdb\.org\/|\/(?!\/))[^\\]*$/)
    .nullable(),
});
const ids = z.array(z.string().regex(/^[\w:-]+$/));
const recordKey = z
  .string()
  .regex(/^[a-zA-Z0-9-]+$/)
  .refine((k) => k !== "constructor" && k !== "prototype");
export function restore(input: unknown, userId: string) {
  const { lists, favorites, saved, pins, goals, rewatches } = z
    .object({
      version: z.literal(1),
      userId: z.literal(userId),
      lists: z.array(z.object({ name: z.string(), films: z.array(film) })),
      favorites: z.array(film).max(4),
      saved: ids,
      pins: ids.max(3),
      goals: z.record(recordKey, z.number().int().nonnegative()),
      rewatches: z.record(recordKey, z.array(z.string().refine((day) => validViewingDay(day)))),
    })
    .parse(input);
  const normalize = ({ tmdbRef, ...item }: z.infer<typeof film>) =>
    tmdbRef ? { ...item, tmdbRef } : item;
  return {
    lists: lists.map((l) => ({ ...l, films: l.films.map(normalize) })),
    favorites: favorites.map(normalize),
    saved,
    pins,
    goals,
    rewatches,
  };
}
