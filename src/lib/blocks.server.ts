import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Context = { userId: string; supabase: SupabaseClient<Database> };

// Both directions. The database shows members only the blocks they made, so the incoming side
// needs the server client. Never return this list as "who blocked me".
export async function excluded(me: string) {
  const ids = new Set<string>();
  for (let start = 0; ;) {
    const { data, error } = await supabaseAdmin
      .from("blocks")
      .select("blocker_id,blocked_id")
      .or(`blocker_id.eq.${me},blocked_id.eq.${me}`)
      .order("blocker_id")
      .order("blocked_id")
      .range(start, start + 499);
    if (error) throw Error("Blocks unavailable");
    if (!data.length) return ids;
    for (const r of data) ids.add(r.blocker_id === me ? r.blocked_id : r.blocker_id);
    start += data.length;
  }
}
export async function ownBlocks({ supabase, userId }: Context) {
  const ids: string[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("blocks")
      .select("blocked_id")
      .eq("blocker_id", userId)
      .order("blocked_id")
      .range(ids.length, ids.length + 499);
    if (error) throw Error("Blocks unavailable");
    if (!data.length) return ids;
    ids.push(...data.map((r) => r.blocked_id));
  }
}
export async function setBlock({ supabase, userId }: Context, target: string, active: boolean) {
  const { error } = active
    ? await supabase
        .from("blocks")
        .upsert(
          { blocker_id: userId, blocked_id: target },
          { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true },
        )
    : await supabase.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", target);
  if (error) throw Error("Block could not be updated");
}

// Keep the unblock control accessible for the person who created the block.
export async function canOpenMember(ctx: Context, target: string) {
  const { data, error } = await supabaseAdmin
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", target)
    .eq("blocked_id", ctx.userId)
    .maybeSingle();
  if (error) throw Error("Access unavailable");
  return !data || (await ownBlocks(ctx)).includes(target);
}
