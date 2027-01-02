import { clearNotificationArchive } from "@/lib/notification-archive";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouteContext } from "@tanstack/react-router";
import { useOwner } from "@/hooks/use-owner";
import { useLang } from "@/lib/i18n";
import { changeAccount, type AccountChange } from "@/lib/account.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { SignOutControl } from "./auth-controls";

async function clearLocal(id: string) {
  try {
    localStorage.removeItem("cinelog-v1:" + id);
    localStorage.removeItem("cinelog-base:" + id);
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("cinelog-compose:" + id + ":")) sessionStorage.removeItem(key);
  } catch {
    /* Storage may be disabled. */
  }
  await clearNotificationArchive(id);
}
export function AccountActions() {
  const owner = useOwner();
  const tr = useLang().lang === "tr";
  const [mode, setMode] = useState<"pause" | "delete" | null>(null);
  return (
    <div className="mt-3 w-full space-y-4 border-t pt-5">
      <h2 className="font-display text-xl">{tr ? "Hesap yönetimi" : "Account management"}</h2>
      {owner.data === true ? (
        <p className="text-sm text-muted-foreground">
          {tr
            ? "Yönetici hesabını dondurmadan veya silmeden önce yönetimi devretmelisin."
            : "Transfer ownership before pausing or deleting the administrator account."}
        </p>
      ) : owner.data === false ? (
        mode ? (
          <AccountForm action={mode} cancel={() => setMode(null)} />
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setMode("pause")}>
              {tr ? "Hesabımı dondur" : "Pause account"}
            </Button>
            <Button variant="ghost" className="text-destructive" onClick={() => setMode("delete")}>
              {tr ? "Hesabımı sil" : "Delete account"}
            </Button>
          </div>
        )
      ) : owner.isError ? (
        <Button onClick={() => owner.refetch()}>{tr ? "Tekrar dene" : "Retry"}</Button>
      ) : null}
    </div>
  );
}
export function AccountForm({
  action,
  cancel,
}: {
  action: AccountChange["action"];
  cancel?: () => void;
}) {
  const tr = useLang().lang === "tr";
  const request = useServerFn(changeAccount);
  const id = useRouteContext({ from: "__root__" }).session?.user.id;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deleting = action === "delete",
    resume = action === "resume";
  const word = tr ? "SİL" : "DELETE";
  const label = resume
    ? tr
      ? "Hesabımı yeniden aç"
      : "Reactivate account"
    : deleting
      ? tr
        ? "Hesabımı kalıcı olarak sil"
        : "Permanently delete account"
      : tr
        ? "Hesabımı dondur"
        : "Pause account";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!id || busy) return;
    const form = new FormData(e.currentTarget);
    const confirmation = String(form.get("confirmation") ?? "")
      .trim()
      .toLocaleUpperCase(tr ? "tr" : "en");
    if (deleting && confirmation !== word)
      return setError(tr ? "Onay için SİL yaz." : "Type DELETE to confirm.");
    setBusy(true);
    setError("");
    try {
      const result = await request({
        data: { action, password: String(form.get("password") ?? ""), confirmation },
      });
      if (result === "invalid") return setError(tr ? "Şifren yanlış." : "Incorrect password.");
      if (result !== "ok") throw Error();
      if (resume) return window.location.reload();
      if (deleting) {
        await clearLocal(id).catch(() =>
          window.alert(
            tr
              ? "Hesap silindi. Bildirim geçmişini kaldırmak için tarayıcıdan bu sitenin verilerini temizle."
              : "Account deleted. Clear site data to remove local notification history.",
          ),
        );
      }
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.replace("/");
    } catch {
      setError(
        tr
          ? "İşlem tamamlanamadı. Lütfen tekrar dene."
          : "Could not complete the request. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="max-w-md space-y-4 rounded-2xl border bg-card p-5" onSubmit={submit}>
      <h2 className="font-display text-xl">{label}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {resume
          ? tr
            ? "Hesabın donduruldu. Profilini ve gönderilerini tekrar görünür yapmak için şifreni gir."
            : "Your account is paused. Enter your password to restore your profile and posts."
          : deleting
            ? tr
              ? "Hesabın, profilin, gönderilerin ve arşivin kalıcı olarak silinir. Bu işlem geri alınamaz. Daha önce gönderdiğin mesajlar alıcılarda kalabilir."
              : "Your account, profile, posts and archive will be permanently deleted. This cannot be undone. Delivered messages may remain with recipients."
            : tr
              ? "Profilin ve gönderilerin gizlenir, oturumların kapatılır. Mesaj geçmişi korunur. Tekrar giriş yaptığında hesabını yeniden açabilirsin."
              : "Your profile and posts will be hidden and sessions signed out. Message history is preserved. Sign in again to reactivate."}
      </p>
      <label className="block text-sm">
        {tr ? "Mevcut şifre" : "Current password"}
        <Input
          className="mt-2"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          maxLength={1024}
        />
      </label>
      {deleting && (
        <label className="block text-sm">
          {tr ? "Onaylamak için SİL yaz" : "Type DELETE to confirm"}
          <Input className="mt-2" name="confirmation" autoComplete="off" required maxLength={6} />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? (tr ? "İşleniyor…" : "Working…") : label}
        </Button>
        {cancel ? (
          <Button type="button" variant="ghost" disabled={busy} onClick={cancel}>
            {tr ? "Vazgeç" : "Cancel"}
          </Button>
        ) : (
          <SignOutControl>
            <Button type="button" variant="ghost" disabled={busy}>
              {tr ? "Çıkış yap" : "Sign out"}
            </Button>
          </SignOutControl>
        )}
      </div>
    </form>
  );
}
