import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "./member-middleware";
const id = z.number().int().positive().max(9999999999);
const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("list") }),
  z.object({
    op: z.literal("save"),
    id,
    lead: z.union([z.literal(0), z.literal(1), z.literal(7)]),
  }),
  z.object({ op: z.literal("remove"), id }),
  z.object({ op: z.literal("read"), id }),
  z.object({ op: z.literal("readAll") }),
]);
export type ReminderAction = z.infer<typeof input>;
export const releaseReminder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => input.parse(v))
  .handler(async ({ context, data }) => {
    const { reminders } = await import("./release-reminders.server");
    return reminders(
      { supabase: context.supabase as unknown as SupabaseClient, userId: context.userId },
      data,
    );
  });
