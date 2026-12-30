import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth as authenticated } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
export const requireSupabaseAuth = createMiddleware({ type: "function" })
  .middleware([authenticated])
  .server(async ({ context, next }) => {
    const { data, error } = await (context.supabase as unknown as SupabaseClient).rpc("cl_allowed");
    if (error || data !== true) throw Error("Access restricted");
    return next();
  });
