import type { SupabaseClient } from "@supabase/supabase-js";
import { releaseDetails } from "./tmdb.server";
import {
  canSchedule,
  istanbulDay,
  needsReleaseCheck,
  reminderDay,
  shouldTrigger,
  type ReleaseReminder,
} from "./release-reminders";
import type { ReminderAction } from "./release-reminders.functions";

const table = "movie_release_reminders";
const fields = "tmdb_id,title,release_on,lead_days,checked_at,check_ok,triggered_at,read_at";
const limit = 100;
type Context = { supabase: SupabaseClient; userId: string };

// A member-scoped client never queries another member's reminders. RLS also enforces ownership.
async function list({ supabase, userId }: Context, now: Date): Promise<ReleaseReminder[]> {
  const { data, error } = await supabase
    .from(table)
    .select(fields)
    .eq("member", userId)
    .limit(limit);
  if (error) throw Error("Reminders unavailable");
  const rows = (data ?? []) as ReleaseReminder[];
  const updates = rows
    .filter((row) => needsReleaseCheck(row, now))
    .sort(
      (a, b) =>
        (reminderDay(a.release_on, a.lead_days) ?? "9999-12-31").localeCompare(
          reminderDay(b.release_on, b.lead_days) ?? "9999-12-31",
        ) || a.checked_at.localeCompare(b.checked_at),
    );
  const today = istanbulDay(now);
  // Always process every due row. Limit speculative future checks and concurrent TMDB calls.
  const dueCount = updates.filter((row) => {
    const day = reminderDay(row.release_on, row.lead_days);
    return day && day <= today;
  }).length;
  updates.splice(Math.max(6, dueCount));
  const checked = new Map<number, ReleaseReminder>();
  for (let i = 0; i < updates.length; i += 6)
    await Promise.all(
      updates.slice(i, i + 6).map(async (row) => {
        let change: Partial<ReleaseReminder>;
        try {
          const fresh = await releaseDetails(row.tmdb_id);
          change = { ...fresh, checked_at: now.toISOString(), check_ok: true };
        } catch {
          change = { checked_at: now.toISOString(), check_ok: false };
        }
        const next = { ...row, ...change };
        if (shouldTrigger(next, now)) change.triggered_at = now.toISOString();
        const result = await supabase
          .from(table)
          .update(change)
          .eq("member", userId)
          .eq("tmdb_id", row.tmdb_id)
          .eq("checked_at", row.checked_at)
          .eq("lead_days", row.lead_days)
          .is("triggered_at", null)
          .select(fields)
          .maybeSingle();
        if (result.error) throw Error("Reminder refresh unavailable");
        if (result.data) checked.set(row.tmdb_id, result.data as ReleaseReminder);
      }),
    );
  const output = rows.map((row) => checked.get(row.tmdb_id) ?? row);
  return output.sort(
    (a, b) =>
      (b.triggered_at ?? "").localeCompare(a.triggered_at ?? "") ||
      (a.release_on ?? "9999-12-31").localeCompare(b.release_on ?? "9999-12-31"),
  );
}

export async function reminders(ctx: Context, action: ReminderAction, now = new Date()) {
  const { supabase, userId } = ctx;
  if (action.op === "list") return list(ctx, now);
  if (action.op === "save") {
    const fresh = await releaseDetails(action.id);
    if (!canSchedule(fresh.release_on, action.lead, istanbulDay(now)))
      throw Error("Release date unavailable");
    const existing = await supabase
      .from(table)
      .select("tmdb_id")
      .eq("member", userId)
      .eq("tmdb_id", action.id)
      .maybeSingle();
    if (existing.error) throw Error("Reminder lookup failed");
    if (!existing.data) {
      const count = await supabase
        .from(table)
        .select("tmdb_id", { count: "exact", head: true })
        .eq("member", userId);
      if (count.error || (count.count ?? 0) >= limit) throw Error("Reminder limit");
    }
    const row = {
      member: userId,
      tmdb_id: action.id,
      ...fresh,
      lead_days: action.lead,
      checked_at: now.toISOString(),
      check_ok: true,
      triggered_at: null,
      read_at: null,
    };
    if (shouldTrigger(row, now)) Object.assign(row, { triggered_at: now.toISOString() });
    const result = await supabase.from(table).upsert(row, { onConflict: "member,tmdb_id" });
    if (result.error) throw Error("Could not save reminder");
  } else if (action.op === "remove") {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("member", userId)
      .eq("tmdb_id", action.id);
    if (error) throw Error("Could not cancel reminder");
  } else {
    let query = supabase
      .from(table)
      .update({ read_at: now.toISOString() })
      .eq("member", userId)
      .not("triggered_at", "is", null)
      .is("read_at", null);
    if (action.op === "read") query = query.eq("tmdb_id", action.id);
    if ((await query).error) throw Error("Could not mark reminder read");
  }
  return list(ctx, now);
}
