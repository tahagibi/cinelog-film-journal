import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Resume must be available before the active-member gate.
const change = z
  .object({
    action: z.enum(["pause", "resume", "delete"]),
    password: z.string().min(1).max(1024),
    confirmation: z.string().max(6),
  })
  .strict()
  .refine((d) => d.action !== "delete" || ["SİL", "DELETE"].includes(d.confirmation));
export type AccountChange = z.infer<typeof change>;
export const changeAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => change.parse(d))
  .handler(async ({ context, data }) => {
    const { manageAccount } = await import("./account.server");
    return manageAccount(context.userId, data);
  });
