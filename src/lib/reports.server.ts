import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reportablePost } from "./text-posts.server";
import { reportableMessage } from "./chat.server";
import type { ReportData } from "./device.functions";
export async function fileReport(ctx: Parameters<typeof reportablePost>[0], data: ReportData) {
  const s = data.subject;
  let author: string | null;
  if (s.kind === "message") author = await reportableMessage(ctx, s.room, s.id);
  else if (s.kind === "post") author = await reportablePost(ctx, s.id, s.reply);
  else {
    const result =
      s.kind === "profile"
        ? await ctx.supabase.from("profiles").select("user_id").eq("user_id", s.id).maybeSingle()
        : s.kind === "review"
          ? await ctx.supabase.from("review_feed").select("user_id").eq("id", s.id).maybeSingle()
          : await ctx.supabase
              .from("review_comments")
              .select("user_id")
              .eq("id", s.id)
              .maybeSingle();
    if (result.error || !result.data) throw Error("Unavailable");
    author = result.data.user_id;
  }
  if (!author || author === ctx.userId) throw Error("Unavailable");
  const { error } = await (supabaseAdmin as unknown as SupabaseClient).rpc("cl_report", {
    sender_in: ctx.userId,
    author_in: author,
    subject_in: s,
    reason_in: data.reason,
  });
  if (error) throw Error("Report unavailable");
}
