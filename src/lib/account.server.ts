import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { AccountChange } from "./account.functions";
import { OFFICIAL } from "./official";

export async function cleanup(client: SupabaseClient) {
  for (let i = 0; i < 30; i++) {
    const { data, error } = await client.rpc("cl_cleanup_batch");
    if (error) throw Error("Storage queue unavailable");
    const rows = data as { bucket: string; path: string }[];
    if (!rows.length) return;
    for (const bucket of new Set(rows.map((r) => r.bucket))) {
      const paths = rows.filter((r) => r.bucket === bucket).map((r) => r.path);
      if ((await client.storage.from(bucket).remove(paths)).error)
        throw Error("Storage cleanup pending");
    }
  }
}
export async function manageAccount(
  id: string,
  input: AccountChange,
): Promise<"ok" | "invalid" | "failed"> {
  if (
    id === OFFICIAL ||
    (input.action === "delete" && !["SİL", "DELETE"].includes(input.confirmation))
  )
    return "failed";
  const auth = await verifyOperator(id, input.password, input.action === "pause");
  if (auth !== "ok") return auth;
  const client = supabaseAdmin as unknown as SupabaseClient;
  const admin = client.auth.admin;
  if (input.action === "delete") {
    if ((await admin.deleteUser(id)).error) return "failed";
    // An outage must not report a committed deletion as failed. Queue stays private for retry.
    await cleanup(client).catch(() => console.warn("Account storage cleanup pending"));
  } else {
    const { error } = await client.rpc("cl_account_pause", {
      member_in: id,
      paused_in: input.action === "pause",
    });
    if (error) return "failed";
  }
  return "ok";
}

export async function verifyOperator(id: string, password: string, global = false) {
  const client = supabaseAdmin as unknown as SupabaseClient;
  const admin = client.auth.admin;
  const { data, error } = await admin.getUserById(id);
  if (error || !data.user?.email || data.user.id !== id) return "failed";
  const response = await fetch(process.env["SUPABASE_URL"] + "/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: {
      apikey: process.env["SUPABASE_PUBLISHABLE_KEY"]!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: data.user.email, password: password }),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) return response.status === 400 ? "invalid" : "failed";
  const verified = await response.json();
  if (!verified.access_token) return "failed";
  const match = verified.user?.id === id;
  const logout = await admin.signOut(verified.access_token, match && global ? "global" : "local");
  if (!match || logout.error) return "failed";
  return "ok" as const;
}
