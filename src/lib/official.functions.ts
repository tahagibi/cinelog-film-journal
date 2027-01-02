import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "./member-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CatalogEntry } from "./official";
const uuid = z.string().uuid();
const target = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("post"),
    ref: z.string().regex(/^[a-f0-9-]{36}_[a-f0-9-]{36}$/),
    reply: uuid.nullish(),
  }),
  z.object({ kind: z.enum(["review", "comment"]), ref: uuid }),
]);
const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("trashPreview") }),
  z.object({ op: z.literal("emptyTrash"), version: z.string().regex(/^[a-f0-9]{32}$/) }),
  z.object({
    op: z.literal("publish"),
    body: z.string().trim().min(1).max(500),
    pin: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7), z.literal(-1)]),
    notify: z.boolean(),
    comments: z.boolean(),
  }),
  z.object({
    op: z.literal("list"),
    mode: z.enum(["all", "bin", "official"]),
    offset: z.number().int().nonnegative(),
    term: z.string().max(100),
  }),
  z.object({
    op: z.literal("change"),
    target,
    restore: z.boolean(),
    archive: z.string().nullable().optional(),
  }),
]);
export type OfficeAction = z.infer<typeof input>;
export const office = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => input.parse(v))
  .handler(
    async ({
      context,
      data,
    }): Promise<{
      rows: CatalogEntry[];
      next: number | null;
      trash?: { count: number; version: string };
    }> => {
      const { runOffice } = await import("./official.server");
      return runOffice(context.supabase as unknown as SupabaseClient, data, context.userId);
    },
  );
