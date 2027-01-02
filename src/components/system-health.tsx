import { HealthTrends } from "./health-trends";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Info,
  Clock3,
  Database,
  ExternalLink,
  Server,
  ShieldCheck,
} from "lucide-react";
import {
  type SystemHealth as Health,
  type HealthStatus,
  labels,
  summarize,
  advice,
} from "@/lib/system-health";
import { displayDate } from "@/lib/display-date";

const statusLabel: Record<HealthStatus, [string, string]> = {
  ok: ["Test geçti", "Passed"],
  limited: ["Temel test geçti", "Basic check passed"],
  failed: ["Kontrol başarısız", "Check failed"],
  unknown: ["Ölçülemedi", "Not measured"],
};
const statusColor: Record<HealthStatus, string> = {
  ok: "text-emerald-400",
  limited: "text-sky-400",
  failed: "text-destructive",
  unknown: "text-gold",
};
const icons = { ok: CheckCircle2, limited: Info, failed: AlertTriangle, unknown: CircleHelp };
function bytes(value: number, lang: string) {
  const unit = value >= 1024 ** 3 ? 1024 ** 3 : 1024 ** 2;
  return (
    new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value / unit) +
    (unit === 1024 ** 3 ? " GB" : " MB")
  );
}
export function SystemHealthPanel({
  health: h,
  tr,
  refreshing,
  auto,
  setAuto,
}: {
  health: Health;
  tr: boolean;
  refreshing: boolean;
  auto: boolean;
  setAuto: (v: boolean) => void;
}) {
  const t = (a: string, b: string) => (tr ? a : b),
    lang = tr ? "tr-TR" : "en-GB",
    totals = summarize(h.checks),
    history = h.history;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-lg">
            <Activity className="size-5 text-primary" />
            {t("Servis kontrolleri", "Service checks")}
          </h3>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={auto && !h.extended}
              disabled={!!h.extended}
              onChange={(e) => setAuto(e.currentTarget.checked)}
              className="accent-primary"
            />
            {t("Otomatik yenile (2 dk.)", "Auto refresh (2 min.)")}
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["ok", "limited", "failed", "unknown"] as const).map((status) => {
            const Icon = icons[status];
            return (
              <div key={status} className="rounded-xl border bg-background p-3">
                <div
                  className={
                    "flex items-center gap-2 text-xs " +
                    (totals[status] ? statusColor[status] : "text-muted-foreground")
                  }
                >
                  <Icon className="size-4 shrink-0" />
                  {statusLabel[status][tr ? 0 : 1]}
                </div>
                <strong className="mt-1 block text-2xl tabular-nums">{totals[status]}</strong>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            "Mavi işaret, kartta yazan temel kontrolün geçtiğini gösterir. Kullanıcı işleminin tamamı sınanmadı. Kontroller panel açıkken çalışır.",
            "Blue indicates that the listed basic check passed. Full user flows are untested. Checks run while this panel is open.",
          )}
        </p>
      </div>
      <HealthTrends h={h} tr={tr} />
      <details className="rounded-xl border p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          {t("Ayrıca denenmesi gereken işlemler", "Flows to verify separately")}
        </summary>
        <p className="mt-2 text-muted-foreground">
          {t(
            "Bu rapor hizmetlere erişimi ölçer. Aşağıdaki işlemleri otomatik olarak tamamlamaz. Yalnızca test hesaplarıyla dene.",
            "This report checks service access. Verify the following separately with test accounts.",
          )}
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {(tr
            ? [
                "Yeni hesap açma, kullanıcı adı ve e-posta değişikliğini onaylama",
                "İki cihazda oturum açma ve tümünden çıkış",
                "Mesajı karşı cihazda alma, okuma ve yanıt gönderme",
                "Arşiv değişikliğinin ikinci cihaza aktarılması ve yedekten geri yükleme",
                "Gönderi paylaşma, bildirim alma ve hatırlatıcı teslimi",
              ]
            : [
                "Registration, username change and email confirmation",
                "Two-device sign-in and global sign-out",
                "Message delivery, read receipts and replies",
                "Library sync and restoring a backup",
                "Publishing, notifications and reminder delivery",
              ]
          ).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
      {(totals.failed > 0 || totals.unknown > 0) && (
        <div role="status" className="rounded-xl border p-3 text-sm">
          {h.checks
            .filter((c) => c.status === "failed" || c.status === "unknown")
            .map((c) => (
              <p key={c.id} className={statusColor[c.status]}>
                {labels[c.id][tr ? 0 : 1]} · {statusLabel[c.status][tr ? 0 : 1]}
              </p>
            ))}
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "Raporu yenileyip tekrar kontrol et. Ölçülemeyen sonuçlar arıza sayılmaz.",
              "Refresh to retry. Missing measurements do not establish an outage.",
            )}
          </p>
        </div>
      )}
      <div className="grid gap-2 md:grid-cols-2">
        {h.checks.map((c) => {
          const Icon = icons[c.status],
            label = labels[c.id];
          return (
            <article key={c.id} className="rounded-xl border bg-background p-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <strong>{label[tr ? 0 : 1]}</strong>
                <span
                  className={"flex items-center gap-1 text-xs font-medium " + statusColor[c.status]}
                >
                  <Icon className="size-4 shrink-0" />
                  {statusLabel[c.status][tr ? 0 : 1]}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {c.id === "reminders" && c.status === "unknown"
                  ? t(
                      "Örnek filmin Türkiye vizyon tarihi alınamadı. Tarih hesabı doğrulanamadı.",
                      "No Turkish date for the sample movie. Scheduling could not be verified.",
                    )
                  : h.extended && c.id === "runtime"
                    ? t(
                        "Canlı giriş sayfası yanıtı ve CineLog başlığı.",
                        "Live login page response and CineLog text.",
                      )
                    : h.extended && c.id === "storage"
                      ? t(
                          "Üç özel depoda geçici dosya yazma, okuma, karşılaştırma ve silme.",
                          "Temporary write, read, comparison and deletion in three private buckets.",
                        )
                      : h.extended && c.id === "media"
                        ? t(
                            "Geçici test görselini kaydetme, geri okuma ve silme.",
                            "Temporary image upload, readback and deletion.",
                          )
                        : label[tr ? 2 : 3]}
              </p>
              {(c.status === "failed" || c.status === "unknown") && (
                <p className="text-xs">{advice(c.id, tr)}</p>
              )}
              {c.ms !== null && (
                <span className="text-xs tabular-nums text-muted-foreground">{c.ms} ms</span>
              )}
            </article>
          );
        })}
      </div>
      <div className="rounded-xl border p-3 space-y-3">
        <h3 className="flex items-center gap-2 font-display text-lg">
          <Clock3 className="size-5 text-primary" />
          {t("Son 24 saat", "Last 24 hours")}
        </h3>
        {history ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                [t("Kaydedilen 5 dk. dilimi", "Recorded 5-min slots"), history.samples],
                [t("Hatalı kontrol dilimi", "Failed check slots"), history.failed_samples],
                [t("Yakalanan sunucu 5xx", "Captured server 5xx"), history.errors],
              ].map(([name, value]) => (
                <div className="rounded-lg bg-background p-2.5" key={name}>
                  <span className="block text-xs text-muted-foreground">{name}</span>
                  <strong className="text-xl tabular-nums">{value}</strong>
                </div>
              ))}
            </div>
            <div
              className="flex items-end gap-1 h-10"
              role="img"
              aria-label={t(
                "Son kontrol dilimleri, eski kayıttan yeniye",
                "Recent check slots, oldest to newest",
              )}
            >
              {[...history.recent].reverse().map((s) => (
                <div
                  key={s.slot}
                  title={displayDate(s.checked_at, tr, "stamp") + " · " + s.failed + "/" + s.total}
                  className={
                    "min-w-1 flex-1 rounded-sm " +
                    (s.failed ? "bg-destructive" : "bg-emerald-500/60")
                  }
                  style={{
                    height: s.failed
                      ? Math.max(16, (100 * s.failed) / Math.max(1, s.total)) + "%"
                      : "20%",
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t(
              "Geçmiş alınamadı; sıfır hata varsayılmıyor.",
              "History unavailable; zero errors is not assumed.",
            )}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {t(
            "Yalnızca yeni sürümün kaydettiği kontroller ve uygulama sunucusunun yakaladığı HTTP 5xx yanıtları. Platform kesintileri, tarayıcı hataları ve kayıt iletilememesi kapsanmaz.",
            "Only checks saved by this version and captured app-server HTTP 5xx responses. Platform outages, browser errors and failed telemetry writes are not covered.",
          )}
        </p>
      </div>
      <div className="rounded-xl border p-3 space-y-2">
        <h3 className="flex items-center gap-2 font-display text-lg">
          <Database className="size-5 text-primary" />
          {t("Kullanım", "Usage")}
        </h3>
        {h.usage ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-background p-3">
              <p className="text-xs text-muted-foreground">
                {t("Veritabanı boyutu", "Database size")}
              </p>
              <strong>{bytes(h.usage.db_bytes, lang)}</strong>
            </div>
            <div className="rounded-lg bg-background p-3">
              <p className="text-xs text-muted-foreground">
                {t("Depolama nesneleri", "Storage objects")} · {h.usage.storage_objects}
              </p>
              <strong>{bytes(h.usage.storage_bytes, lang)}</strong>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground">{t("Kullanım ölçülemedi.", "Usage unavailable.")}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {t(
            "Gerçek ölçülen boyutlar; plan kotası, bant genişliği ve API limitleri burada ölçülmez.",
            "Measured sizes; plan quota, bandwidth and API limits are not measured here.",
          )}
        </p>
        <a
          href="https://supabase.com/dashboard"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Supabase <ExternalLink className="size-3" />
        </a>
      </div>
      <div className="rounded-xl border p-3 space-y-2">
        <h3 className="flex items-center gap-2 font-display text-lg">
          <Server className="size-5 text-primary" />
          {t("Yayın ve sürüm", "Deployment & version")}
        </h3>
        <p>
          {h.deployment.host} ·{" "}
          {h.deployment.environment ?? t("Ortam bilgisi yok", "Environment unknown")} ·{" "}
          {h.deployment.commit?.slice(0, 7) ?? t("Sürüm bilgisi yok", "Version unknown")}
        </p>
        <a
          href="https://vercel.com/dashboard"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          {t("Vercel yayınları ve logları", "Vercel deployments and logs")}{" "}
          <ExternalLink className="size-3" />
        </a>
        <p className="text-xs text-muted-foreground">
          {t(
            "Harici Vercel durum/limit raporu bağlı değil; sunucuya erişim yukarıda ölçülüyor.",
            "External Vercel status/limit reporting is not connected; server reachability is measured above.",
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4" /> {t("Son kontrol", "Last checked")}:{" "}
        {displayDate(h.checked, tr, "stamp")}
        {refreshing && " · " + t("Yenileniyor…", "Refreshing…")}
      </div>
    </div>
  );
}
