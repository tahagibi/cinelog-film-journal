import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ready, put, get, RevisionConflict } from "./chat-storage.server";
// Refresh events carry no content. Call negotiation is transient and relayed by authorized handlers.
export async function liveTopic(user: string) {
  await ready(true);
  const path = "wake/" + user;
  try {
    return await get<string>(path);
  } catch {
    const token = crypto.randomUUID();
    try {
      await put(path, token);
      return token;
    } catch (e) {
      if (!(e instanceof RevisionConflict)) throw e;
      return get<string>(path);
    }
  }
}
export async function wake(users: string[], kind: "chat" | "activity" | "library" | "block") {
  if (!supabaseAdmin.channel) return;
  try {
    if (!(await ready())) return;
    await Promise.allSettled(
      [...new Set(users)].map(async (user) => {
        const token = await get<string>("wake/" + user);
        if (!token) return;
        const channel = supabaseAdmin.channel("wake-" + token);
        try {
          await channel.httpSend("refresh", { kind }, { timeout: 1500 });
        } finally {
          await supabaseAdmin.removeChannel(channel);
        }
      }),
    );
  } catch {
    /* Existing polling recovers from unavailable realtime. */
  }
}
