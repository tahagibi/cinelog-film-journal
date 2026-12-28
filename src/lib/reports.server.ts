import { ready, put, RevisionConflict } from "./chat-storage.server";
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
  await ready(true);
  const path =
    "reports/" +
    ctx.userId +
    "/" +
    s.kind +
    "." +
    s.id +
    (s.kind === "post" && s.reply ? "." + s.reply : "");
  try {
    await put(path, { ...data, author, created: new Date().toISOString() });
  } catch (e) {
    if (!(e instanceof RevisionConflict)) throw e;
  }
}
