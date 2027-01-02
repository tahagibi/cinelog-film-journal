import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const timestamp = z.string().refine((s) => Number.isFinite(Date.parse(s)));
const sessions = z.array(
  z.object({
    is_current: z.boolean(),
    platform: z.string().max(30),
    browser: z.string().max(30),
    started: timestamp.nullable(),
    refreshed: timestamp.nullable(),
  }),
);
export async function listMySessions() {
  const { data, error } = await (supabase as unknown as SupabaseClient).rpc("cl_my_sessions");
  if (error) throw Error("Session list unavailable");
  const rows = sessions.parse(data);
  if (rows.filter((s) => s.is_current).length !== 1) throw Error("Current session unavailable");
  return rows;
}
export async function signOutEverywhere(expectedUser: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== expectedUser) throw Error("Session changed");
  const result = await supabase.auth.signOut({ scope: "global" });
  if (result.error) throw Error("Could not sign out everywhere");
}
// Only a confirmed server revocation should clear a session. Ignore network errors.
export async function verifyOpenSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const { error } = await supabase.auth.getUser(session.access_token);
  if (error?.code !== "session_not_found" && error?.code !== "user_not_found") return;
  const latest = await supabase.auth.getSession();
  if (latest.data.session?.access_token === session.access_token)
    await supabase.auth.signOut({ scope: "local" });
}
