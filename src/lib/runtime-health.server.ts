import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function recordServerFailure(status: number, env = process.env) {
  if (status < 500 || status > 599 || !env["SUPABASE_SERVICE_ROLE_KEY"]) return;
  try {
    await (supabaseAdmin as unknown as SupabaseClient)
      .rpc("cl_health_error")
      .abortSignal(AbortSignal.timeout(1200));
  } catch {
    // Best effort. The database can itself be the cause of an outage.
  }
}
