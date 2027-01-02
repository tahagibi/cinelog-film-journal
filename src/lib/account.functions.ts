import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Resume must be available before the active-member gate.
const change = z
  .object({
    action: z.enum(["pause", "resume", "delete"]),
    password: z.string().min(1).max(1024),
    confirmation: z.string().max(6),
  })
  .strict()
  .refine((d) => d.action !== "delete" || ["SİL", "DELETE"].includes(d.confirmation));
export type AccountChange = z.infer<typeof change>;
export const changeAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => change.parse(d))
  .handler(async ({ context, data }) => {
    const session = await (context.supabase as unknown as SupabaseClient).rpc("cl_session_ready");
    if (session.error || session.data !== true) throw Error("Session unavailable");
    const { manageAccount } = await import("./account.server");
    return manageAccount(context.userId, data);
  });

export const verifyCurrentPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => z.string().min(1).max(1024).parse(value))
  .handler(async ({ context, data }) => {
    const { verifyOperator } = await import("./account.server");
    return (await verifyOperator(context.userId, data)) === "ok";
  });
