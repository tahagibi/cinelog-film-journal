import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { SystemHealth } from "@/lib/system-health";
import { displayDate } from "@/lib/display-date";
export function HealthTrends({ h, tr }: { h: SystemHealth; tr: boolean }) {
  const t = (a: string, b: string) => (tr ? a : b);
  const last = useRef("");
  const problems = h.checks
    .filter((c) => c.status === "failed")
    .map((c) => c.id)
    .join(",");
  useEffect(() => {
    if (problems && problems !== last.current)
      toast.error(
        tr
          ? "Servis kontrolü başarısız. Raporu incele."
          : "Service check failed. Review the report.",
      );
    if (!problems && last.current && !h.checks.some((c) => c.status === "unknown"))
      toast.success(tr ? "Servis kontrolleri düzeldi." : "Service checks recovered.");
    last.current = problems;
  }, [problems, h, tr]);
  if (!h.windows)
    return (
      <p className="text-xs text-muted-foreground">
        {t("Dönem özeti alınamadı.", "Period summary unavailable.")}
      </p>
    );
  return (
    <section className="space-y-2">
      <h3 className="font-display text-lg">{t("Ölçüm geçmişi", "Check history")}</h3>
      <div className="grid gap-2 md:grid-cols-3">
        {h.windows.map((w) => {
          const known = w.samples - w.unknown;
          return (
            <div key={w.days} className="min-w-0 space-y-1 rounded-xl border bg-card p-3">
              <strong>
                {w.days === 1 ? t("24 saat", "24 hours") : w.days + t(" gün", " days")}
              </strong>
              <p className="text-xl font-semibold tabular-nums">
                {known
                  ? new Intl.NumberFormat(tr ? "tr-TR" : "en", {
                      style: "percent",
                      maximumFractionDigits: 2,
                    }).format(1 - w.failed / known)
                  : "—"}
              </p>
              <p className="text-xs">
                {known}/{w.samples} {t("ölçülebilen dilim", "measured intervals")} · {w.ms} ms{" "}
                {t("ortalama", "average")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("Son başarı", "Last pass")} ·{" "}
                {w.last_ok ? displayDate(w.last_ok, tr, "stamp") : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("Son hata", "Last failure")} ·{" "}
                {w.last_failed ? displayDate(w.last_failed, tr, "stamp") : "—"}
              </p>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          "Yüzde, gözlenen 5 dakikalık dilimlerin başarı oranıdır. Aynı dilimde en kötü sonuç korunur. Panel kapalıyken ölçüm yapılmaz. Kesintisiz erişim garantisi vermez.",
          "Pass rate for observed five-minute intervals. The worst result is retained. No sampling while closed. This is not continuous uptime.",
        )}
      </p>
    </section>
  );
}
