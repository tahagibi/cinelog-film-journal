import { ready, snapshot, list } from "./chat-storage.server";
async function outgoing(id: string) {
  return (await snapshot<{ blocked: string[] }>("preferences/" + id)).value?.blocked ?? [];
}
// Index entries are candidates only. Recheck the authoritative revision after concurrent edits.
export async function excluded(me: string) {
  if (!(await ready())) return new Set<string>();
  const ids = new Set(await outgoing(me));
  for (let offset = 0; ; offset += 100) {
    const batch = await list("blocked-by/" + me, 100, offset);
    for (let i = 0; i < batch.length; i += 8)
      await Promise.all(
        batch.slice(i, i + 8).map(async (id) => {
          if ((await outgoing(id)).includes(me)) ids.add(id);
        }),
      );
    if (batch.length < 100) return ids;
  }
}
