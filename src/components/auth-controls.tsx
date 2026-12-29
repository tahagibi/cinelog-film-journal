import { useState, cloneElement, type ReactElement } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "./ui/dialog";
import { toast } from "sonner";

type Mode = "login" | "register" | "forgot" | "password";
type Child = { children: ReactElement<{ onClick?: () => void }> };

function Account({
  initial,
  children,
  open = false,
}: {
  initial: Mode;
  children?: ReactElement;
  open?: boolean;
}) {
  const tr = useLang().lang === "tr";
  const [mode, set] = useState(initial);
  const [busy, wait] = useState(false);
  const [note, say] = useState("");
  const labels = tr
    ? {
        login: "Giriş yap",
        register: "Hesap oluştur",
        forgot: "Sıfırlama bağlantısı gönder",
        password: "Yeni şifre belirle",
      }
    : {
        login: "Sign in",
        register: "Create account",
        forgot: "Send reset link",
        password: "Set new password",
      };
  const change = (next: Mode) => {
    say("");
    set(next);
  };
  return (
    <Dialog
      defaultOpen={open}
      onOpenChange={(v) => {
        if (!v) {
          change(initial);
          if (open) window.location.replace("/");
        }
      }}
    >
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="max-w-sm rounded-2xl bg-card">
        <DialogTitle className="font-display text-2xl">{labels[mode]}</DialogTitle>
        <DialogDescription>
          {mode === "password"
            ? tr
              ? "En az 8 karakter kullan."
              : "Use at least 8 characters."
            : tr
              ? "CineLog için e-posta adresini kullan."
              : "Use your email address for CineLog."}
        </DialogDescription>
        <form
          key={mode}
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const data = new FormData(e.currentTarget);
            const email = String(data.get("email") ?? "").trim();
            const password = String(data.get("password") ?? "");
            const auth = supabase.auth;
            const home = window.location.origin + "/";
            wait(true);
            say("");
            try {
              if (mode === "forgot") {
                const { error } = await auth.resetPasswordForEmail(email, {
                  redirectTo: home + "?reset=1",
                });
                if (error) throw error;
                say(
                  tr
                    ? "Hesap varsa e-postana bağlantı gelecek."
                    : "If the account exists, check your inbox.",
                );
                return;
              }
              if (mode === "password") {
                const { error } = await auth.updateUser({ password });
                if (error) throw error;
              } else {
                const { data, error } =
                  mode === "login"
                    ? await auth.signInWithPassword({ email, password })
                    : await auth.signUp({ email, password, options: { emailRedirectTo: home } });
                if (error) throw error;
                if (!data.session) {
                  say(
                    tr ? "Devam etmek için e-postanı kontrol et." : "Check your email to continue.",
                  );
                  return;
                }
              }
              window.location.replace("/feed");
            } catch {
              say(
                mode === "login"
                  ? tr
                    ? "Giriş başarısız. E-posta ve şifreni kontrol et."
                    : "Sign-in failed. Check your credentials."
                  : tr
                    ? "İşlem tamamlanamadı. Lütfen yeniden dene."
                    : "Could not complete the request. Please retry.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          {mode !== "password" && (
            <label className="grid gap-2 text-sm">
              {tr ? "E-posta" : "Email"}
              <Input required type="email" autoComplete="email" name="email" />
            </label>
          )}
          {mode !== "forgot" && (
            <label className="grid gap-2 text-sm">
              {tr ? "Şifre" : "Password"}
              <Input
                required
                type="password"
                minLength={mode === "login" ? 1 : 8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                name="password"
              />
            </label>
          )}
          {note && (
            <p role="status" className="text-sm text-muted-foreground">
              {note}
            </p>
          )}
          <Button className="w-full rounded-full" disabled={busy}>
            {busy ? "…" : labels[mode]}
          </Button>
          {(mode === "login" || mode === "forgot") && (
            <Button
              type="button"
              disabled={busy}
              className="w-full"
              variant="ghost"
              onClick={() => change(mode === "login" ? "forgot" : "login")}
            >
              {mode === "forgot" ? labels.login : tr ? "Şifremi unuttum" : "Forgot password?"}
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function SignInControls() {
  const { t } = useLang();
  const reset =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("reset");
  return (
    <div className="flex flex-wrap gap-3">
      <Account initial="register">
        <Button size="lg">{t("Create account")}</Button>
      </Account>
      <Account initial="login">
        <Button size="lg" variant="outline">
          {t("Sign in")}
        </Button>
      </Account>
      {reset && <Account initial="password" open />}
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
export function ManageAccountControl({ children }: Child) {
  return <Account initial="password">{children}</Account>;
}
