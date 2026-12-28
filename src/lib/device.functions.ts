import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
export const getTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { liveTopic } = await import("./live.server");
    return liveTopic(context.userId);
  });
export const syncLibrary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ version: z.string().uuid().nullable(), payload: z.string().max(1500000) })
      .optional()
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { syncDevice } = await import("./device.server");
    return syncDevice(context.userId, data);
  });
export const getExclusions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { excluded } = await import("./blocks.server");
    return [...(await excluded(context.userId))];
  });
const uuid = z.string().uuid();
const pair = z.string().regex(/^[a-f0-9-]{36}_[a-f0-9-]{36}$/i);
const subject = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("profile"), id: uuid }),
  z.object({ kind: z.literal("review"), id: uuid }),
  z.object({ kind: z.literal("comment"), id: uuid }),
  z.object({ kind: z.literal("post"), id: pair, reply: uuid.optional() }),
  z.object({ kind: z.literal("message"), id: uuid, room: z.union([uuid, pair]) }),
]);
export type Subject = z.infer<typeof subject>;
const report = z.object({ subject, reason: z.enum(["abuse", "spam", "privacy", "other"]) });
export type ReportData = z.infer<typeof report>;
export const submitReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => report.parse(d))
  .handler(async ({ context, data }) => {
    const { fileReport } = await import("./reports.server");
    await fileReport(context, data);
  });
export const clearCopies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { eraseCopies } = await import("./device.server");
    await eraseCopies(context.userId);
  });
