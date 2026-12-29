import { useState, cloneElement, type ReactElement } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import "./auth-controls.css";
type Child = { children: ReactElement<{ onClick?: () => void }> };
function Entry({ children, manage = false }: Child & { manage?: boolean }) {
  const { lang, setLang } = useLang(),
    tr = lang === "tr";
  const [email, setEmail] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const google = import.meta.env["VITE_GOOGLE_AUTH"] === "true";
  const failed = () =>
    setNote(
      tr ? "İşlem tamamlanamadı. Lütfen yeniden dene." : "Unable to continue. Please try again.",
    );
  return (
    <Dialog.Root
      onOpenChange={() => {
        setSent(false);
        setEmail("");
        setNote("");
      }}
    >
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="cine-entry">
          <Dialog.Content aria-describedby={undefined} className="cine-entry-body">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const params = new FormData(e.currentTarget);
                const addr = email.trim();
                setBusy(true);
                setNote("");
                try {
                  const home = window.location.origin + "/";
                  if (manage) {
                    const { error } = await supabase.auth.updateUser(
                      { email: addr },
                      { emailRedirectTo: home },
                    );
                    if (error) throw error;
                    setNote(
                      tr
                        ? "Değişikliği onaylamak için e-postalarını kontrol et."
                        : "Check your inboxes to confirm the change.",
                    );
                  } else if (sent) {
                    const { data, error } = await supabase.auth.verifyOtp({
                      email: addr,
                      type: "email",
                      token: String(params.get("code")).trim(),
                    });
                    if (error || !data.session) throw Error();
                    window.location.replace("/feed");
                  } else {
                    const { error } = await supabase.auth.signInWithOtp({
                      email: addr,
                      options: { emailRedirectTo: home },
                    });
                    if (error) throw error;
                    setSent(true);
                  }
                } catch {
                  failed();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Dialog.Title>
                {manage
                  ? tr
                    ? "E-postayı değiştir"
                    : "Change email"
                  : sent
                    ? tr
                      ? "E-postanı kontrol et"
                      : "Check your email"
                    : tr
                      ? "Başlayalım"
                      : "Get started"}
              </Dialog.Title>
              {!sent && !manage && google && (
                <>
                  <button
                    className="provider"
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const { error } = await supabase.auth.signInWithOAuth({
                          provider: "google",
                          options: { redirectTo: window.location.origin + "/" },
                        });
                        if (error) throw error;
                      } catch {
                        failed();
                        setBusy(false);
                      }
                    }}
                  >
                    <span aria-hidden="true">G</span>
                    {tr ? "Google ile devam et" : "Continue with Google"}
                  </button>
                  <div className="separator">{tr ? "VEYA" : "OR"}</div>
                </>
              )}
              {sent ? (
                <>
                  <p>
                    {tr
                      ? "E-postandaki bağlantıyı aç veya gelen kodu gir."
                      : "Open the link in your email or enter the code you received."}
                  </p>
                  <input
                    key="code"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                    pattern="[0-9]{6,10}"
                    aria-label={tr ? "Kod" : "Code"}
                    placeholder={tr ? "Kod" : "Code"}
                  />
                </>
              ) : (
                <input
                  key="email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder={tr ? "E-posta" : "Email"}
                  aria-label={tr ? "E-posta" : "Email"}
                  required
                  readOnly={busy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
              <button className="next" type="submit" disabled={busy || !email.trim()}>
                {busy ? "…" : tr ? "Devam et" : "Continue"}
              </button>
              {note && <p role="alert">{note}</p>}
              {sent && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSent(false);
                    setNote("");
                  }}
                >
                  {tr ? "E-postayı değiştir" : "Change email"}
                </button>
              )}
            </form>
            <Dialog.Close className="exit" aria-label={tr ? "Geri" : "Back"}>
              ‹
            </Dialog.Close>
            <label className="locale">
              <select
                aria-label="Language / Dil"
                value={lang}
                onChange={(e) => setLang(e.target.value === "tr" ? "tr" : "en")}
              >
                <option value="en">English</option>
                <option value="tr">Türkçe</option>
              </select>
              <ChevronDown size={12} />
            </label>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function SignInControls() {
  const { t } = useLang();
  return (
    <div className="flex flex-wrap gap-3">
      <Entry>
        <Button size="lg">{t("Create account")}</Button>
      </Entry>
      <Entry>
        <Button size="lg" variant="outline">
          {t("Sign in")}
        </Button>
      </Entry>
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
  return <Entry manage>{children}</Entry>;
}
