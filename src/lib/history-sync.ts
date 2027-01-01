import type { SupabaseClient } from "@supabase/supabase-js";
import type { Notification } from "./social";
import type { Archive } from "./notification-archive";

type Reference = Pick<Notification, "id" | "kind" | "created" | "review" | "post"> & {
  actor: string;
  seen: boolean;
};
type Row = ((Reference & { removed: false }) | { id: string; removed: true }) & {
  cursor_id: number;
};
export async function readHistory(db: SupabaseClient, local: Archive) {
  const known = new Map(local.items.map((n) => [n.id, n.actor]));
  const rows: Row[] = [];
  let cursor = 0;
  for (;;) {
    const { data, error } = await db.rpc("cl_history_page", { after_seq: cursor });
    if (error || !Array.isArray(data)) throw Error("History unavailable");
    rows.push(...data);
    if (data.length < 500) break;
    const next = Number(data.at(-1).cursor_id);
    if (!(next > cursor)) throw Error("Invalid history page");
    cursor = next;
  }
  const ids = new Set<string>(),
    read: string[] = [],
    removed: string[] = [];
  const missing: Reference[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    ids.add(r.id);
    if (r.removed) {
      removed.push(r.id);
      continue;
    }
    if (r.seen) {
      read.push(r.id);
      seen.add(r.id);
    }
    if (!known.has(r.id)) missing.push(r);
  }
  // Resolve member information through the viewer's current profile permissions.
  const actors = new Map<string, Notification["actor"]>();
  const users = [...new Set(missing.map((r) => r.actor))];
  for (let i = 0; i < users.length; i += 60) {
    const { data, error } = await db
      .from("profiles")
      .select("user_id,username,display_name")
      .in("user_id", users.slice(i, i + 60));
    if (error) throw Error("History profiles unavailable");
    for (const p of data)
      actors.set(p.user_id, {
        id: p.user_id,
        name: p.display_name,
        username: p.username,
        photo: null,
      });
  }
  const incoming = missing.flatMap(({ id, kind, created, post, review, actor }) => {
    const person = actors.get(actor);
    return person ? [{ id, kind, created, post, review, actor: person }] : [];
  });
  return { ids, seen, read, removed, incoming };
}
export async function writeHistory(
  db: SupabaseClient,
  archive: Archive,
  remote: Awaited<ReturnType<typeof readHistory>>,
) {
  const deleted = new Set(remote.removed);
  const batch: (Reference | { id: string; removed: true })[] = archive.removed
    .filter((id) => !deleted.has(id))
    .map((id) => ({ id, removed: true }));
  for (const n of archive.items) {
    if (
      n.kind === "request" ||
      deleted.has(n.id) ||
      (remote.ids.has(n.id) && (!n.read || remote.seen.has(n.id)))
    )
      continue;
    batch.push({
      id: n.id,
      kind: n.kind,
      created: n.created,
      review: n.review,
      post: n.post,
      actor: n.actor.id,
      seen: n.read,
    });
  }
  for (let i = 0; i < batch.length; i += 200) {
    const { error } = await db.rpc("cl_history_save", { batch: batch.slice(i, i + 200) });
    if (error) throw Error("History write failed");
  }
}
