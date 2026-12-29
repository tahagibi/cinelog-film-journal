import { supabase } from "@/integrations/supabase/client";

// A browser navigation hint only. Server functions independently verify the bearer token.
export async function loadSession() {
  if (typeof window === "undefined") return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  const { id, email } = session.user;
  return {
    user: {
      id,
      email: email ?? null,
      name:
        typeof session.user.user_metadata?.["username"] === "string"
          ? (session.user.user_metadata["username"] as string)
          : null,
      image: null as string | null,
    },
  };
}
