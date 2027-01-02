import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { listMySessions } from "@/lib/account-sessions";
import { recentLogins, factorExpiry } from "@/lib/security";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

function useWords() {
  const { lang } = useLang();
  return (a: string, b: string) => (lang === "tr" ? a : b);
}
function Challenge({ id, done }: { id: string; done: () => void }) {
  const t = useWords();
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(false);
  return (
    <form
      className="mt-3 grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
        setBusy(true);
        fail(false);
        try {
          const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code });
          if (error) throw error;
          done();
        } catch {
          fail(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("Doğrulama uygulamasındaki 6 haneli kod", "Six-digit authenticator code")}
        <Input
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </label>
      {error && (
        <p role="alert">
          {t(
            "Kod doğrulanamadı. Yeni kodla tekrar dene.",
            "Verification failed. Try a fresh code.",
          )}
        </p>
      )}
      <Button disabled={busy}>{t("Doğrula", "Verify")}</Button>
    </form>
  );
}
export function FactorGate({ children }: { children: ReactNode }) {
  const t = useWords();
  const [gate, setGate] = useState<string | null>(null);
  useEffect(() => {
    let live = true,
      timer: number | undefined;
    void (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session)
        return location.pathname === "/account-email" || location.pathname === "/password"
          ? "open"
          : "failed";
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(
        data.session.access_token,
      );
      if (level.error) throw level.error;
      if (level.data.nextLevel !== "aal2") return "open";
      const expires = factorExpiry(level.data.currentAuthenticationMethods);
      if (level.data.currentLevel === "aal2" && expires > Date.now()) {
        const check = () => {
          if (!live) return;
          const left = expires - Date.now();
          if (left <= 0) location.reload();
          else timer = window.setTimeout(check, Math.min(left, 86400000));
        };
        check();
        return "open";
      }
      const factors = await supabase.auth.mfa.listFactors();
      return (
        factors.data?.totp[0]?.id ??
        (factors.data?.all.every((f) => f.status !== "verified") ? "open" : "failed")
      );
    })()
      .then((result) => {
        if (live) setGate(result);
      })
      .catch(() => {
        if (live) setGate("failed");
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  if (gate === "open") return <>{children}</>;
  return (
    <main className="mx-auto mt-20 max-w-sm space-y-4 rounded-xl border bg-card p-5">
      <h1 className="font-display text-xl">{t("Oturum doğrulama", "Verify session")}</h1>
      {!gate ? (
        <p>{t("Kontrol ediliyor…", "Checking…")}</p>
      ) : gate === "failed" ? (
        <Button onClick={() => location.reload()}>{t("Tekrar dene", "Try again")}</Button>
      ) : (
        <Challenge id={gate} done={() => location.reload()} />
      )}
      {gate && (
        <Button variant="outline" onClick={() => void supabase.auth.signOut({ scope: "local" })}>
          {t("Çıkış yap", "Sign out")}
        </Button>
      )}
    </main>
  );
}
export function FactorSettings() {
  const t = useWords();
  const [draft, setDraft] = useState<{ id: string; qr: string } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(false),
    [confirm, ask] = useState(false);
  const q = useQuery({
    queryKey: ["my-factors"],
    gcTime: 0,
    queryFn: async () => {
      const result = await supabase.auth.mfa.listFactors();
      if (result.error) throw result.error;
      return result.data.totp;
    },
  });
  const factor = q.data?.[0];
  async function change(id?: string) {
    if (busy) return;
    setBusy(true);
    fail(false);
    try {
      if (id) {
        const r = await supabase.auth.mfa.unenroll({ factorId: id });
        if (r.error) throw r.error;
        setDraft(null);
        ask(false);
        if (factor) await supabase.auth.refreshSession();
        await q.refetch();
      } else {
        const r = await supabase.auth.mfa.enroll({
          factorType: "totp",
          issuer: "CineLog",
          friendlyName: "CineLog " + Date.now(),
        });
        if (r.error) throw r.error;
        setDraft({ id: r.data.id, qr: r.data.totp.qr_code });
      }
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 text-sm">
      <h3 className="font-semibold">{t("İki aşamalı doğrulama", "Two-step verification")}</h3>
      <p className="text-muted-foreground">
        {t(
          "İsteğe bağlıdır. Aynı oturumda en fazla 90 gün geçerlidir. Yeni girişte tekrar kod istenir. Telefonunu değiştirmeden önce uygulamanı güvenle aktar. Koduna erişimini kaybedersen hesabına giremeyebilirsin.",
          "Optional. Valid for up to 90 days in the same session. A new sign-in requires a new code. Transfer it before replacing your phone. Losing access can lock you out.",
        )}
      </p>
      {(error || q.isError) && <p role="alert">{t("İşlem tamamlanamadı.", "Request failed.")}</p>}
      {q.isError ? (
        <Button onClick={() => void q.refetch()}>{t("Yeniden dene", "Retry")}</Button>
      ) : (
        q.data &&
        (factor ? (
          confirm ? (
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} variant="destructive" onClick={() => void change(factor.id)}>
                {t("Doğrulamayı kaldır", "Remove factor")}
              </Button>
              <Button variant="outline" onClick={() => ask(false)}>
                {t("Vazgeç", "Cancel")}
              </Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => ask(true)}>
              {t("Etkin · Kapat", "Enabled · Disable")}
            </Button>
          )
        ) : draft ? (
          <div>
            <p>
              {t(
                "QR kodu doğrulama uygulamanla tara. Kimseyle paylaşma.",
                "Scan privately with your authenticator. Do not share this QR code.",
              )}
            </p>
            <img
              className="my-2 size-52 max-w-full bg-white p-2"
              src={draft.qr}
              alt="CineLog TOTP QR"
            />
            <Challenge id={draft.id} done={() => location.reload()} />
            <Button
              className="mt-2"
              variant="outline"
              disabled={busy}
              onClick={() => void change(draft.id)}
            >
              {t("Vazgeç", "Cancel")}
            </Button>
          </div>
        ) : (
          <Button disabled={busy} onClick={() => void change()}>
            {t("Doğrulama uygulaması bağla", "Connect authenticator")}
          </Button>
        ))
      )}
    </section>
  );
}
export function SessionNotice({ id }: { id: string }) {
  const t = useWords();
  const key = "cl-session-seen:" + id;
  const [since, mark] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || Date.now() - 86400000;
    } catch {
      return Date.now();
    }
  });
  const q = useQuery({
    queryKey: ["session-notice", id],
    queryFn: listMySessions,
    refetchInterval: 120000,
    retry: false,
    gcTime: 0,
  });
  const rows = recentLogins(q.data ?? [], since);
  if (!rows.length) return null;
  const frequent = rows.filter((r) => Date.now() - Date.parse(r.started!) < 600000).length >= 3;
  return (
    <aside
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-md rounded-xl border bg-card p-4 text-sm shadow-xl"
      role="alert"
    >
      <strong>
        {frequent
          ? t("Kısa sürede birden fazla giriş", "Several sign-ins in a short time")
          : t("Yeni oturum algılandı", "New session detected")}
      </strong>
      <p>
        {rows.length} · {rows[0]!.browser} · {rows[0]!.platform}
      </p>
      <p>
        {t(
          "Sen değilsen Ayarlar bölümünden tüm oturumları kapat ve şifreni değiştir.",
          "If this wasn’t you, close all sessions in Settings and change your password.",
        )}
      </p>
      <Button
        className="mt-2"
        onClick={() => {
          const now = Date.now();
          mark(now);
          try {
            localStorage.setItem(key, String(now));
          } catch {
            /* session only */
          }
        }}
      >
        {t("Anladım", "Dismiss")}
      </Button>
    </aside>
  );
}
