import { Brand } from "./brand";
import { USERNAME_PATTERN } from "@/lib/username";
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
export function FactorSettings({
  username,
  userId,
}: {
  username?: string | null | undefined;
  userId: string;
}) {
  const handle = username && USERNAME_PATTERN.test(username) ? "@" + username : null;
  const account = handle ? "CineLog · " + handle : "CineLog";
  const t = useWords();
  const [draft, setDraft] = useState<{ id: string; qr: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(false),
    [confirm, ask] = useState(false);
  const q = useQuery({
    queryKey: ["my-factors", userId],
    gcTime: 0,
    queryFn: async () => {
      const result = await supabase.auth.mfa.listFactors();
      if (result.error) throw result.error;
      return result.data;
    },
  });
  const factor = q.data?.totp[0];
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
        const used = new Set(q.data?.all.map((f) => f.friendly_name));
        let label = account;
        for (let i = 2; used.has(label); i++) label = account + " (" + i + ")";
        const r = await supabase.auth.mfa.enroll({
          factorType: "totp",
          issuer: "CineLog",
          friendlyName: label,
        });
        if (r.error) throw r.error;
        setDraft({ label, id: r.data.id, qr: r.data.totp.qr_code });
      }
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="w-full min-w-0 space-y-3 rounded-xl border bg-card p-4 text-sm">
      <h3 className="font-semibold">{t("İki aşamalı doğrulama", "Two-step verification")}</h3>
      {factor && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-background p-3">
          <Brand />
          {handle && <span className="break-all text-muted-foreground">{handle}</span>}
        </div>
      )}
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
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:items-center sm:gap-5">
            <figure className="flex min-w-0 flex-col items-center gap-3 rounded-xl border bg-background p-3 text-center">
              <Brand />
              <img
                className="aspect-square w-full max-w-52 rounded-lg bg-white p-3"
                src={draft.qr}
                alt={t("CineLog doğrulama QR kodu", "CineLog verification QR code")}
              />
              <figcaption className="max-w-full break-all text-xs text-muted-foreground">
                {draft.label}
              </figcaption>
            </figure>
            <div className="min-w-0">
              <p>
                {t(
                  "Microsoft Authenticator veya başka bir doğrulama uygulamasıyla QR kodunu tara.",
                  "Scan the QR code with Microsoft Authenticator or another authenticator app.",
                )}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {t(
                  "Bu kod hesabına özeldir. Ekran görüntüsünü paylaşma.",
                  "Keep this code private. Do not share a screenshot.",
                )}
              </p>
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
