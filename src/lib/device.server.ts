import { z } from "zod";
import { restore } from "./backup";
import type { CloudCopy } from "./device-sync";
import { snapshot, ready } from "./chat-storage.server";
import { wake } from "./live.server";
const flags = z.object({
  cover: z
    .union([
      z.literal(""),
      z
        .string()
        .max(310000)
        .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/),
    ])
    .optional(),
  showcase: z
    .object({ key: z.string().uuid(), chosen: z.array(z.string().max(105)).max(13) })
    .nullable()
    .optional(),
  disabledEvents: z.array(z.string()),
  dismissed: z.array(z.string()),
  hiddenReviews: z.array(z.string()),
  large: z.boolean(),
  motion: z.boolean(),
  hideWatched: z.boolean(),
  muted: z.array(z.string()),
});
export async function syncDevice(
  me: string,
  change?: { version: string | null; payload: string | null },
) {
  if (!(await ready(!!change))) return null;
  const doc = await snapshot<CloudCopy>("library/" + me);
  if (!change) return doc.value;
  if ((doc.value?.version ?? null) !== change.version) throw Error("Stale library");
  if (change.payload === null) throw Error("Missing data");
  const input = JSON.parse(change.payload);
  const data = { ...restore({ ...input, userId: me, version: 1 }, me), ...flags.parse(input) };
  const next: CloudCopy = { version: crypto.randomUUID(), data };
  await doc.commit(next);
  await wake([me], "library");
  return next;
}
export async function eraseCopies(me: string) {
  const { removeAccountCopies } = await import("./text-posts.server");
  await ready(true);
  const doc = await snapshot<CloudCopy>("library/" + me);
  await doc.commit({ version: crypto.randomUUID(), data: null });
  await wake([me], "library");
  await removeAccountCopies(me);
}
