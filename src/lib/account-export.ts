import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { archiveFor } from "./notification-archive";
import { readText, myReposts } from "./text-posts.functions";
import { inboxChat, readChat } from "./chat.functions";
import type { Preferences } from "@/hooks/use-library";
import { libraryData } from "./device-sync";
import { syncLibrary } from "./device.functions";
import { dateKey } from "./display-date";

export async function collectPages<T>(
  fetchPage: (offset: number) => Promise<{ items: T[]; next: number | null }>,
) {
  const values: T[] = [];
  let offset = 0;
  for (;;) {
    const { items, next } = await fetchPage(offset);
    values.push(...items);
    if (next === null) return values;
    if (!Number.isSafeInteger(next) || next <= offset) throw Error("Incomplete export");
    offset = next;
  }
}
const sections = [
  ["profiles", "user_id", "user_id"],
  ["user_films", "user_id", "film_id"],
  ["film_notes", "user_id", "film_id"],
  ["reviews", "user_id", "id"],
  ["review_comments", "user_id", "id"],
  ["review_likes", "user_id", "review_id"],
  ["review_ratings", "user_id", "review_id"],
  ["blocks", "blocker_id", "blocked_id"],
  ["follows", "follower_id", "following_id"],
  ["followers", "following_id", "follower_id"],
  ["like_settings", "user_id", "user_id"],
  ["movie_release_reminders", "member", "tmdb_id"],
] as const;
export async function accountExport(owner: string, prefs: Preferences, active: () => boolean) {
  const db = supabase as unknown as SupabaseClient;
  function check() {
    if (!active()) throw Error("Cancelled");
  }
  async function verify() {
    check();
    const result = await db.auth.getUser();
    if (result.error || result.data.user?.id !== owner) throw Error("Account changed");
    return result.data.user;
  }
  const user = await verify();
  const tables: Record<string, unknown[]> = {};
  for (const [name, key, order] of sections) {
    tables[name] = await collectPages(async (offset) => {
      check();
      const table = name === "followers" ? "follows" : name;
      const fields = table === "user_films" ? "*,film:films(id,title,year,source_id)" : "*";
      const { data, error } = await db
        .from(table)
        .select(fields)
        .eq(key, owner)
        .order(order)
        .range(offset, offset + 249);
      if (
        error ||
        !data ||
        data.some((row) => (row as unknown as Record<string, unknown>)[key] !== owner)
      )
        throw Error("Missing account records");
      return { items: data, next: data.length === 250 ? offset + 250 : null };
    });
  }
  const texts = await collectPages(async (offset) => {
    check();
    return readText({ data: { author: owner, offset } });
  });
  const posts = texts
    .filter((p) => p.author.id === owner)
    .map(({ id, created, body, spoiler, photoCount, audience, quote, poll }) => ({
      id,
      created,
      body,
      spoiler,
      photoCount,
      audience,
      quote,
      options: poll?.options,
    }));
  const reposts = await myReposts();
  const messageLog = [];
  let chatPreferences;
  const rooms = await collectPages(async (offset) => {
    check();
    const page = await inboxChat({ data: { offset } });
    chatPreferences = { requests: page.settings.requests, invites: page.settings.invites };
    return { items: page.rooms, next: page.next };
  });
  for (const room of rooms) {
    if (room.state !== "active") continue;
    let before: number | undefined;
    do {
      check();
      const page = await readChat({
        data: { room: room.id, limit: 50, ...(before ? { before } : {}) },
      });
      for (const msg of page.messages)
        if (msg.author.id === owner)
          messageLog.push({
            room: room.id,
            id: msg.id,
            created: msg.created,
            body: msg.body,
            film: msg.film?.ref,
            reply: msg.reply,
            hasPhoto: !!msg.photo,
          });
      if (
        page.before !== undefined &&
        (!(page.before > 0) || (before !== undefined && page.before >= before))
      )
        throw Error("Incomplete conversation");
      before = page.before;
    } while (before);
  }
  const notifications = (await archiveFor(owner)).items.map(
    ({ id, created, kind, read, post, review }) => ({ id, created, kind, read, post, review }),
  );
  const synced = await syncLibrary({ data: undefined });
  await verify();
  check();
  return {
    format: "cinelog-personal-export-v1",
    created: new Date().toISOString(),
    owner,
    email: user.email,
    ...tables,
    posts,
    reposts,
    sentMessages: messageLog,
    chatPreferences,
    notifications,
    settings: libraryData(prefs),
    searches: prefs.history,
    recent: prefs.recent,
    autoSync: prefs.autoSync,
    synced: synced?.data ?? null,
  };
}
export function downloadAccount(data: Awaited<ReturnType<typeof accountExport>>) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "cinelog-account-" + dateKey(new Date()) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
