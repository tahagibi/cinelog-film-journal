import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "./member-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
const action = z.discriminatedUnion("op", [
  z.object({ op: z.literal("growth"), step: z.enum(["day", "week", "month"]) }),
  z.object({ op: z.literal("audit"), page: z.number().int().min(0).max(50000) }),
  z.object({ op: z.literal("health") }),
  z.object({ op: z.literal("films") }),
  z.object({ op: z.literal("cleanup"), version: z.string().length(64) }),
  z.object({
    op: z.literal("delete"),
    target: z.string().uuid(),
    password: z.string().min(1).max(1024),
    reason: z.string().trim().min(3).max(300),
    confirmation: z.string().max(100),
  }),
]);
export type ManagementAction = z.infer<typeof action>;
export type Ranking = { title: string; year: number | null; total: number };
export type Report = {
  since?: string;
  series?: { day: string; active: number | null; joined: number }[];
  watched?: Ranking[];
  favorites?: Ranking[];
  audit?: {
    at_time: string;
    operation: string;
    actor: string | null;
    moderator: string | null;
    target: string | null;
    subject: string | null;
    reason: string | null;
  }[];
  health?: {
    queued: number;
    checked: string;
    latency: number;
    auth: boolean;
    storage: boolean;
    tmdb: boolean;
    detached: number;
    version: string;
  };
};
export const management = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw) => action.parse(raw))
  .handler(async ({ context, data }): Promise<Report> => {
    const { manage } = await import("./management.server");
    return manage(context.supabase as unknown as SupabaseClient, context.userId, data);
  });
