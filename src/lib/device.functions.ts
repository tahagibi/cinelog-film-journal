import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "./member-middleware";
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
    const { ownBlocks } = await import("./blocks.server");
    return ownBlocks(context);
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

// Only return visible profiles, never a directory of people who blocked the requester.
export const lookupMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.string().min(1).max(128).parse(d))
  .handler(async ({ context, data: username }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("*")
      .eq("username", username)
      .maybeSingle();
    if (error) throw Error("Could not load this profile.");
    if (!data || data.user_id === context.userId) return data;
    const { canOpenMember } = await import("./blocks.server");
    return (await canOpenMember(context, data.user_id)) ? data : null;
  });
export const searchMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        q: z.string().max(300),
        offset: z.number().int().min(0).max(2147483500),
        browse: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const term = data.q
      .trim()
      .replace(/^@/, "")
      .replace(/[%*\\,()"\s]+/g, " ")
      .trim()
      .replaceAll("_", "\\_");
    if (!term && !data.browse) return { items: [], next: null };

    const { excluded } = await import("./blocks.server");
    const hidden = await excluded(context.userId);

    // Resume after the last scanned row instead of rescanning previous pages.
    const profiles = context.supabase.from("profiles").select("*");
    const inQuery = hidden.size > 0 && hidden.size <= 100;
    if (inQuery) profiles.not("user_id", "in", "(" + [...hidden].join(",") + ")");
    const limit = hidden.size > 100 ? 80 : 20;
    const { data: rows, error } = await (
      term ? profiles.or(`display_name.ilike.%${term}%,username.ilike.%${term}%`) : profiles
    )
      .order("display_name")
      .order("user_id")
      .range(data.offset, data.offset + limit);
    if (error) throw Error("Could not search people.");
    const items: import("./types").Profile[] = [];
    let n = 0;
    while (n < rows.length && n < limit && items.length < 20) {
      const row = rows[n++]!;
      if (!hidden.has(row.user_id)) items.push(row);
    }
    return { items, next: n < rows.length ? data.offset + n : null };
  });

export const takeDown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => uuid.parse(v))
  .handler(async ({ context, data: ticket }) => {
    const { data, error } = await (
      context.supabase as unknown as import("@supabase/supabase-js").SupabaseClient
    ).rpc("cl_removal", { ticket });
    if (error) throw Error("Unavailable");
    if (data === null) return;
    const target = subject.parse(data.subject);
    const author = uuid.parse(data.author);
    if (target.kind === "post") {
      const { removeReportedPost } = await import("./text-posts.server");
      await removeReportedPost(target.id, author, target.reply);
    } else if (target.kind === "message") {
      const { removeReportedMessage } = await import("./chat.server");
      await removeReportedMessage(target.room, target.id, author);
    } else throw Error("Unsupported");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await (
      supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient
    ).rpc("cl_finish_removal", { ticket, actor_in: context.userId });
    if (result.error) throw Error("Unavailable");
  });
