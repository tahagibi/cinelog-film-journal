import { strength } from "@/lib/security";
import { PrivacyLink } from "@/components/privacy-link";
import { InfoLinks } from "@/components/info-links";
import { afterLogin } from "@/lib/account-path";
import { Link, useRouterState, useRouteContext } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MailCheck,
  UserRound,
} from "lucide-react";
import { Poster } from "./poster";
import { Brand } from "./brand";
import { LangSwitch } from "./language";
import { Button } from "./ui/button";
import { useLang } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { USERNAME_PATTERN } from "@/lib/username";
import "./auth-page.css";

type Mode = "register" | "login" | "forgot-password" | "password" | "account-email";
export function AuthPage({ mode }: { mode: Mode }) {
  const [score, setScore] = useState(-1);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (mode !== "password") return;
    let alive = true;
    void supabase.auth
      .getClaims()
      .then(({ data }) => {
        if (alive)
          setRecovery(
            Boolean(
              data?.claims.amr?.some(
                (a) =>
                  typeof a === "object" &&
                  (a.method === "recovery" ||
                    (a.method === "otp" &&
                      new URLSearchParams(window.location.search).get("recovery") === "1")),
              ),
            ),
          );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mode]);
  const next = useRouterState({ select: (s) => afterLogin(s.location.searchStr) });
  const { lang } = useLang();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const t = (tr: string, en: string) => (lang === "tr" ? tr : en);
  const { session } = useRouteContext({ from: "__root__" });
  const [shown, show] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState("");
  const login = mode === "login",
    register = mode === "register",
    reset = mode === "forgot-password",
    password = mode === "password",
    manage = mode === "account-email";
  const member = password || manage;
  const title = login
    ? t("Giriş yap", "Sign in")
    : register
      ? t("Hesap oluştur", "Create account")
      : reset
        ? t("Şifremi unuttum", "Forgot password")
        : password
          ? t("Şifre belirle", "Set password")
          : t("E-postayı değiştir", "Change email");
  const [lead, accent] = {
    login: [t("Tekrar", "Welcome"), t("hoş geldin.", "back.")],
    register: [t("Hesabını", "Create your"), t("oluştur.", "account.")],
    "forgot-password": [t("Şifreni", "Reset your"), t("sıfırla.", "password.")],
    password: [t("Yeni şifreni", "Set your new"), t("belirle.", "password.")],
    "account-email": [t("E-postanı", "Change your"), t("değiştir.", "email.")],
  }[mode];
  const hint = login
    ? t("Film günlüğüne kaldığın yerden devam et.", "Pick up where you left off.")
    : register
      ? t("İzlediklerini kaydet, yorumlarını paylaş.", "Log your films and share your reviews.")
      : reset
        ? t(
            "Şifreni belirlemek için e-postana bir bağlantı göndereceğiz.",
            "We’ll email you a link to set your password.",
          )
        : password
          ? t("Yeni şifren en az 8 karakter olmalı.", "Use at least 8 characters.")
          : t("Yeni e-posta adresini gir.", "Enter your new email address.");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const handle = (login ? email : String(form.get("username") ?? ""))
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
    const pass = String(form.get("password") ?? "");
    const home = window.location.origin + "/";
    if (register && !USERNAME_PATTERN.test(handle))
      return fail(
        t(
          "Kullanıcı adında 3–24 harf (a–z), rakam veya alt çizgi kullan.",
          "Use 3–24 letters (a–z), numbers or underscores.",
        ),
      );
    if ((register || password) && pass !== form.get("repeat"))
      return fail(t("Şifreler eşleşmiyor.", "Passwords don’t match."));
    fail("");
    setBusy(true);
    try {
      if (register || password) {
        try {
          const [{ exposedPassword }, { passwordRange }] = await Promise.all([
            import("@/lib/password-check"),
            import("@/lib/password.functions"),
          ]);
          if (await exposedPassword(pass, (prefix) => passwordRange({ data: prefix }))) {
            return fail(
              t(
                "Bu şifre daha önce bir veri sızıntısında görülmüş. Farklı bir şifre seç.",
                "This password has appeared in a data breach. Choose a different password.",
              ),
            );
          }
        } catch {
          return fail(
            t(
              "Şifre güvenliği şu an kontrol edilemiyor. Lütfen tekrar dene.",
              "Password check unavailable. Please try again.",
            ),
          );
        }
      }
      const auth = supabase.auth;
      if (login) {
        if (email.includes("@") && !email.startsWith("@")) {
          const { error } = await auth.signInWithPassword({ email, password: pass });
          if (error) throw error;
        } else {
          const r = await fetch("/api/auth/handle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ handle, password: pass }),
          });
          if (!r.ok) throw Error();
          const { error } = await auth.setSession(await r.json());
          if (error) throw error;
        }
        return window.location.replace(next);
      }
      if (register) {
        const { data, error } = await auth.signUp({
          email,
          password: pass,
          options: {
            data: { username: handle },
            emailRedirectTo:
              next === "/feed" ? home : new URL("/?next=" + encodeURIComponent(next), home).href,
          },
        });
        if (error) throw error;
        if (data.session) return window.location.replace(next);
        return finish(
          t(
            "Kaydı tamamlamak için e-postandaki bağlantıyı aç. Zaten hesabın varsa giriş yap.",
            "Check your inbox to confirm your registration. Already registered? Sign in.",
          ),
        );
      }
      if (reset) {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: home });
        if (error) throw error;
        return finish(
          t(
            "Bu adres kayıtlıysa şifreni belirlemek için e-postana gelen bağlantıyı aç.",
            "If registered, open the link in your email to set a password.",
          ),
        );
      }
      const current = String(form.get("current") ?? "");
      if (password && !recovery) {
        const { verifyCurrentPassword } = await import("@/lib/account.functions");
        if (!current || !(await verifyCurrentPassword({ data: current })))
          return fail(t("Mevcut şifre doğrulanamadı.", "Could not verify current password."));
      }
      const { error } = await auth.updateUser(
        password
          ? { password: pass, ...(!recovery ? { current_password: current } : {}) }
          : { email },
        {
          emailRedirectTo: home,
        },
      );
      if (error) throw error;
      finish(
        password
          ? t("Yeni şifren kaydedildi.", "Your password has been saved.")
          : t(
              "Değişikliği onaylamak için iki adresini de kontrol et.",
              "Check both inboxes to confirm the change.",
            ),
      );
    } catch (err) {
      const code = (err as { code?: string })?.code;
      fail(
        code === "over_email_send_rate_limit"
          ? t(
              "E-posta sınırına ulaşıldı. Daha sonra tekrar dene.",
              "Email limit reached. Try again later.",
            )
          : login
            ? t(
                "Giriş yapılamadı. Bilgilerini ve e-posta onayını kontrol et.",
                "Check your credentials and email confirmation.",
              )
            : code === "same_password"
              ? t("Farklı bir şifre seç.", "Choose a different password.")
              : t(
                  "İşlem tamamlanamadı. Bilgilerini kontrol edip tekrar dene.",
                  "Could not continue. Check your details and try again.",
                ),
      );
    } finally {
      setBusy(false);
    }
  }
  const back = member && session ? "/settings" : reset ? "/login" : "/";
  return (
    <main className="cine-access grain" data-mode={mode}>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5 sm:py-7">
        <Link to="/">
          <Brand />
        </Link>
        <LangSwitch />
      </header>
      <div className="access-layout mx-auto w-full max-w-6xl px-6">
        <div className="access-posters" aria-hidden="true">
          <Poster
            src="https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg"
            title=""
            priority
            className="absolute left-0 top-[12%] w-[42%] -rotate-6"
          />
          <Poster
            src="https://image.tmdb.org/t/p/w500/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg"
            title=""
            priority
            className="absolute right-0 top-[12%] w-[42%] rotate-6"
          />
          <Poster
            src="https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg"
            title=""
            priority
            className="absolute left-1/2 top-0 w-[48%] -translate-x-1/2"
          />
        </div>
        <section className="access-form">
          <Link
            className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            to={back}
            replace
            onClick={(event) => {
              if (
                !password &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.altKey &&
                !event.shiftKey &&
                event.button === 0 &&
                window.history.state?.__TSR_index > 0
              ) {
                event.preventDefault();
                window.history.back();
              }
            }}
          >
            <ArrowLeft size={16} />
            {t("Geri", "Back")}
          </Link>
          <h1 className="font-display font-semibold">
            {lead} <em>{accent}</em>
          </h1>
          {done ? (
            <div role="status" className="mt-5 grid gap-5">
              <MailCheck className="text-primary" aria-hidden="true" />
              {done}
              <Link className="underline" to={member ? "/settings" : "/login"} search={true}>
                {member ? t("Ayarlara dön", "Back to settings") : t("Giriş yap", "Sign in")}
              </Link>
            </div>
          ) : member && !session ? (
            <Link
              className="mt-5 block text-soft underline underline-offset-4"
              to="/forgot-password"
            >
              {t("Bağlantı geçersiz. Yeni bağlantı iste.", "Invalid link. Request another.")}
            </Link>
          ) : (
            <>
              <p className="mt-1 mb-6 text-sm leading-relaxed text-muted-foreground">{hint}</p>
              <form method="post" onSubmit={submit} className="grid gap-4">
                {!password && (
                  <label>
                    {login
                      ? t("E-posta veya kullanıcı adı", "Email or username")
                      : t("E-posta", "Email")}
                    <span>
                      {login ? <UserRound /> : <Mail />}
                      <input
                        required
                        name="email"
                        autoComplete={login ? "username" : "email"}
                        type={login ? "text" : "email"}
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={254}
                      />
                    </span>
                  </label>
                )}
                {register && (
                  <label>
                    {t("Kullanıcı adı", "Username")}
                    <span>
                      <AtSign />
                      <input
                        name="username"
                        required
                        maxLength={24}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                      />
                    </span>
                  </label>
                )}
                {password && !recovery && (
                  <label>
                    {t("Mevcut şifre", "Current password")}
                    <span>
                      <LockKeyhole />
                      <input
                        type="password"
                        name="current"
                        required
                        autoComplete="current-password"
                        maxLength={1024}
                      />
                    </span>
                  </label>
                )}
                {!manage && !reset && (
                  <>
                    <label>
                      {password ? t("Yeni şifre", "New password") : t("Şifre", "Password")}
                      <span>
                        <LockKeyhole />
                        <input
                          required
                          name="password"
                          onChange={
                            login
                              ? undefined
                              : (e) => setScore(e.target.value ? strength(e.target.value) : -1)
                          }
                          minLength={login ? 1 : 8}
                          maxLength={1024}
                          type={shown ? "text" : "password"}
                          autoComplete={login ? "current-password" : "new-password"}
                          placeholder={
                            register ? t("En az 8 karakter", "At least 8 characters") : undefined
                          }
                        />
                        <button
                          type="button"
                          aria-label={
                            shown
                              ? t("Şifreyi gizle", "Hide password")
                              : t("Şifreyi göster", "Show password")
                          }
                          onClick={() => show(!shown)}
                        >
                          {shown ? <EyeOff /> : <Eye />}
                        </button>
                      </span>
                    </label>
                    {!login && score >= 0 && (
                      <div role="status" className="text-sm text-muted-foreground">
                        <div className="mb-1 flex gap-1" aria-hidden>
                          {[1, 2, 3].map((i) => (
                            <span
                              key={i}
                              className={
                                "h-1 flex-1 rounded-full " +
                                (score >= i ? "bg-primary" : "bg-muted")
                              }
                            />
                          ))}
                        </div>
                        {t("Şifre gücü", "Password strength")} ·{" "}
                        {
                          (lang === "tr"
                            ? ["En az 8 karakter", "Zayıf", "Orta", "Güçlü"]
                            : ["At least 8 characters", "Weak", "Fair", "Strong"])[score]
                        }
                      </div>
                    )}
                    {!login && (
                      <label>
                        {t("Şifre tekrarı", "Confirm password")}
                        <span>
                          <LockKeyhole />
                          <input
                            name="repeat"
                            autoComplete="new-password"
                            required
                            type={shown ? "text" : "password"}
                          />
                        </span>
                      </label>
                    )}
                  </>
                )}
                {login && (
                  <Link
                    to="/forgot-password"
                    className="justify-self-end text-sm text-muted-foreground hover:text-foreground"
                  >
                    {t("Şifremi unuttum", "Forgot password?")}
                  </Link>
                )}
                {error && (
                  <p role="alert" className="text-sm text-rose-300">
                    {error}
                  </p>
                )}
                <PrivacyLink area="account" />
                <Button
                  className="mt-1 h-12 rounded-xl text-base font-semibold"
                  disabled={!ready || busy}
                  type="submit"
                >
                  {busy
                    ? "…"
                    : reset
                      ? t("Bağlantı gönder", "Send link")
                      : member
                        ? t("Kaydet", "Save")
                        : title}
                  <ArrowRight />
                </Button>
              </form>
              {(login || register) && (
                <p className="mt-5 text-center text-sm text-muted-foreground">
                  {login
                    ? t("Hesabın yok mu?", "New here?")
                    : t("Zaten hesabın var mı?", "Already a member?")}{" "}
                  <Link
                    to={login ? "/register" : "/login"}
                    search={true}
                    className="font-semibold text-foreground hover:underline"
                  >
                    {login ? t("Hesap oluştur", "Create account") : t("Giriş yap", "Sign in")}
                  </Link>
                </p>
              )}
            </>
          )}
          {(login || register) && (
            <div className="mt-5 border-t pt-3">
              <InfoLinks separate />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
