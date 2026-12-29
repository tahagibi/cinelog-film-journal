import { cloneElement, type ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { toast } from "sonner";
type Child = { children: ReactElement<{ onClick?: () => void }> };
export function SignInControls() {
  const { t } = useLang();
  return (
    <div className="flex flex-wrap gap-3">
      <Button size="lg" asChild>
        <Link to="/register">{t("Create account")}</Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link to="/login">{t("Sign in")}</Link>
      </Button>
    </div>
  );
}
export function SignOutControl({ children }: Child) {
  const tr = useLang().lang === "tr";
  return cloneElement(children, {
    onClick: async () => {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) toast.error(tr ? "Çıkış yapılamadı." : "Sign-out failed.");
    },
  });
}
