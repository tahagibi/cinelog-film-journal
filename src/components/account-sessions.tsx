import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Monitor, Smartphone, Tablet, RefreshCw, LogOut, Laptop } from "lucide-react";
import { listMySessions, signOutEverywhere } from "@/lib/account-sessions";
import { displayDate } from "@/lib/display-date";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

export function AccountSessions({ userId }: { userId: string }) {
  const tr = useLang().lang === "tr";
  const t = (a: string, b: string) => (tr ? a : b);
  const [open, setOpen] = useState(false);
  const [all, showAll] = useState(false);
  const query = useQuery({
    queryKey: ["account-sessions", userId],
    queryFn: listMySessions,
    gcTime: 0,
    refetchInterval: 60000,
    retry: 1,
  });
  const logout = useMutation({ mutationFn: () => signOutEverywhere(userId), retry: false });
  const rows = query.data ?? [];
  return (
    <section
      className="mt-2 w-full min-w-0 rounded-2xl border bg-card p-4 sm:p-5 space-y-3"
      aria-label={t("Oturumlar ve cihazlar", "Sessions and devices")}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("Oturumlar ve cihazlar", "Sessions and devices")}
        </h3>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("Oturumları yenile", "Refresh sessions")}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw className={query.isFetching ? "animate-spin" : ""} />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          "Her tarayıcı ayrı bir oturum açabilir. Cihaz bilgisi tarayıcıdan tahmin edilir. Yenileme zamanı son kullanım saati olmayabilir.",
          "Each browser may have its own session. Device names are estimated. Refresh time may differ from last activity.",
        )}
      </p>
      {query.isPending ? (
        <p role="status">{t("Oturumlar yükleniyor…", "Loading sessions…")}</p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t("Oturumlar alınamadı. Yenilemeyi dene.", "Unable to load sessions. Try refreshing.")}
        </p>
      ) : (
        <>
          <ul className="divide-y">
            {rows.slice(0, all ? rows.length : 4).map((s, i) => {
              const Icon =
                s.platform === "iPad"
                  ? Tablet
                  : ["iPhone", "Android"].includes(s.platform)
                    ? Smartphone
                    : s.platform === "unknown"
                      ? Monitor
                      : Laptop;
              const name =
                [s.browser, s.platform].filter((x) => x !== "unknown").join(" · ") ||
                t("Bilinmeyen cihaz", "Unknown device");
              return (
                <li key={i} className="flex gap-3 py-3">
                  <Icon className="mt-1 size-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{name}</span>
                      {s.is_current && (
                        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs text-foreground">
                          {t("Bu oturum", "This session")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("Giriş", "Signed in")} ·{" "}
                      {s.started ? displayDate(s.started, tr, "stamp") : "—"}
                    </p>
                    {s.refreshed && (
                      <p className="text-xs text-muted-foreground">
                        {t("Son yenileme", "Last refresh")} ·{" "}
                        {displayDate(s.refreshed, tr, "stamp")}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length > 4 && (
            <Button variant="ghost" size="sm" onClick={() => showAll(!all)}>
              {all
                ? t("Daha az göster", "Show less")
                : t("Tümünü göster", "Show all") + " (" + rows.length + ")"}
            </Button>
          )}
        </>
      )}
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!logout.isPending) {
            logout.reset();
            setOpen(v);
          }
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" className="w-full whitespace-normal h-auto py-2.5">
            <LogOut />
            {t("Tüm cihazlardan çıkış yap", "Sign out on all devices")}
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[calc(100%-2rem)] rounded-2xl bg-card">
          <DialogTitle className="pr-6">
            {t("Tüm oturumlar kapatılsın mı?", "Sign out everywhere?")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Bu cihazdan da çıkış yapacaksın. Diğer açık ekranların kapanması biraz sürebilir. Yeniden giriş yapman gerekecek.",
              "This device will also sign out. Other open screens may take a while to update. You’ll need to sign in again.",
            )}
          </DialogDescription>
          {logout.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t(
                "Tüm cihazlardan çıkış doğrulanamadı. Bağlantını kontrol edip tekrar dene.",
                "Could not confirm sign-out. Check your connection and try again.",
              )}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={logout.isPending} onClick={() => setOpen(false)}>
              {t("Vazgeç", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={logout.isPending || logout.isSuccess}
              onClick={() => logout.mutate()}
            >
              {logout.isPending ? "…" : t("Tümünden çık", "Sign out everywhere")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
