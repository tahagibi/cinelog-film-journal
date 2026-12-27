// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/",
      hooks: {
        session: {
          create: {
            // Every member needs a profile row; created here on sign-in, idempotent.
            before: async ({ user }) => {
              try {
                const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
                const { suggestUsername } = await import("@/lib/username");
                const { error } = await supabaseAdmin.from("profiles").upsert(
                  {
                    user_id: user.id,
                    username: suggestUsername(user.name ?? user.email, user.id),
                    display_name: (user.name ?? user.email?.split("@")[0] ?? "Film lover").slice(0, 60),
                    avatar_url: user.image ?? null,
                  },
                  { onConflict: "user_id", ignoreDuplicates: true },
                );
                if (error) console.error("Could not create the member profile", error);
              } catch (error) {
                console.error("Could not create the member profile", error);
              }
            },
          },
        },
      },
    });
  }
  return instance;
}
