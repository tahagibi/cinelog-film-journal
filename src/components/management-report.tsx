import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, ChartColumn, History, Clapperboard, RefreshCw, Trash2 } from "lucide-react";
import { management, type ManagementAction, type Ranking } from "@/lib/management.functions";
import { displayDate, localDate } from "@/lib/display-date";
import { useLang } from "@/lib/i18n";
import { SystemHealthPanel } from "./system-health";
import { Confirm } from "./moderation";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { OFFICIAL } from "@/lib/official";
import type { Member } from "@/lib/community";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from "./ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export function DeleteMember({ row }: { row: Member }) {
  const tr = useLang().lang === "tr",
    run = useServerFn(management),
    cache = useQueryClient();
  const [open, set] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  if (row.id === OFFICIAL || !row.username) return null;
  const handle = "@" + row.username;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!busy) {
          set(v);
          fail(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="mt-2 text-destructive">
          <Trash2 />
          {tr ? "Hesabı sil" : "Delete account"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card rounded-2xl break-words">
        <DialogTitle>
          {handle} · {tr ? "Kalıcı silme" : "Permanent deletion"}
        </DialogTitle>
        <DialogDescription>
          {tr
            ? "Giriş hesabı, profil ve ilişkili kayıtlar silinir. Dosya temizliği sıraya alınır. İletilmiş mesajlar kalabilir. Bu işlem geri alınamaz."
            : "Deletes the login, profile and related records. File cleanup is queued. Delivered messages may remain. This cannot be undone."}
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = new FormData(e.currentTarget);
            const confirmation = String(form.get("confirm")),
              reason = String(form.get("reason")).trim(),
              password = String(form.get("password"));
            if (confirmation !== handle || reason.length < 3) {
              fail(true);
              return;
            }
            lock(true);
            fail(false);
            try {
              await run({ data: { op: "delete", target: row.id, confirmation, reason, password } });
              set(false);
              toast.success(tr ? "Hesap silindi" : "Account deleted");
              void cache.invalidateQueries();
            } catch {
              fail(true);
            } finally {
              lock(false);
            }
          }}
        >
          <label className="grid gap-2 text-sm">
            {tr ? "Silme gerekçesi" : "Deletion reason"}
            <Textarea name="reason" minLength={3} maxLength={300} required />
          </label>
          <label className="grid gap-2 text-sm">
            {tr ? "Onaylamak için yaz" : "Type to confirm"} · {handle}
            <Input name="confirm" autoComplete="off" required />
          </label>
          <label className="grid gap-2 text-sm">
            {tr ? "Kendi yönetici şifren" : "Your admin password"}
            <Input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {tr
                ? "İşlem doğrulanamadı. Hesabı, gerekçeyi ve şifreni kontrol et."
                : "Could not verify. Check the account, reason and password."}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => set(false)}>
              {tr ? "Vazgeç" : "Cancel"}
            </Button>
            <Button type="submit" disabled={busy} variant="destructive">
              {busy ? "…" : tr ? "Kalıcı olarak sil" : "Delete permanently"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const verbs: Record<string, [string, string]> = {
  "restriction/-1": ["Kısıtlama kaldırıldı", "Restriction lifted"],
  "restriction/0": ["Kalıcı yasak", "Permanent ban"],
  delete_requested: ["Silme talebi", "Deletion requested"],
  deleted: ["Hesap silindi", "Account deleted"],
  delete_failed: ["Silme başarısız", "Deletion failed"],
  ticket: ["Kayıt durumu", "Ticket status"],
  clean_requested: ["Temizlik talebi", "Cleanup requested"],
  clean_actions: ["Bağlantısız kayıtlar temizlendi", "Orphan records cleared"],
  empty_trash: ["Çöp kutusu boşaltıldı", "Trash emptied"],
  trash: ["Çöpe taşındı", "Moved to trash"],
  restore: ["Geri yüklendi", "Restored"],
  remove: ["İçerik kaldırıldı", "Content removed"],
  official_post: ["CineLog gönderisi", "CineLog post"],
  badge_granted: ["Rozet verildi", "Badge granted"],
  badge_revoked: ["Rozet kaldırıldı", "Badge revoked"],
  broadcast: ["Bildirim gönderildi", "Notification sent"],
  withdraw_broadcast: ["Bildirim kaldırıldı", "Notification withdrawn"],
  publish: ["Duyuru yayımlandı", "Announcement published"],
  withdraw: ["Duyuru kaldırıldı", "Announcement withdrawn"],
};
function Ranked({ rows, title, tr }: { rows: Ranking[]; title: string; tr: boolean }) {
  return (
    <div className="min-w-0">
      <h3 className="font-display text-lg">{title}</h3>
      {!rows.length && (
        <p className="text-sm text-muted-foreground">{tr ? "Henüz kayıt yok" : "No records yet"}</p>
      )}
      {rows.map((r, i) => (
        <div key={i} className="flex items-baseline gap-3 border-b py-2 text-sm">
          <span className="text-muted-foreground tabular-nums">{i + 1}</span>
          <span className="flex-1 break-words">
            {r.title} <small>{r.year}</small>
          </span>
          <b className="text-gold">{r.total}</b>
        </div>
      ))}
    </div>
  );
}
export function ManagementReport({ id }: { id: string }) {
  const tr = useLang().lang === "tr",
    run = useServerFn(management);
  const t = (a: string, b: string) => (tr ? a : b);
  const tabs = [
    ["growth", ChartColumn, t("Üye grafikleri", "Growth")],
    ["films", Clapperboard, t("Film sıralaması", "Film rankings")],
    ["audit", History, t("İşlem geçmişi", "Audit log")],
    ["health", Activity, t("Sistem sağlığı", "System health")],
  ] as const;
  const [extended, expand] = useState(false);
  const [auto, setAuto] = useState(true);
  const [tab, choose] = useState<(typeof tabs)[number][0] | null>(null),
    [step, period] = useState<"day" | "week" | "month">("day"),
    [page, turn] = useState(0);
  const action: ManagementAction =
    tab === "growth"
      ? { op: tab, step }
      : tab === "audit"
        ? { op: tab, page }
        : tab === "health" && extended
          ? { op: "health", extended: true }
          : { op: tab ?? "health" };
  const query = useQuery({
    queryKey: ["management", id, action],
    enabled: !!tab,
    queryFn: () => run({ data: action }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: tab === "health" && auto && !extended ? 120000 : false,
    refetchIntervalInBackground: false,
  });
  const data = query.data,
    h = data?.health;
  return (
    <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map(([key, Icon, label]) => (
          <Button
            key={key}
            variant={tab === key ? "default" : "outline"}
            size="sm"
            aria-pressed={tab === key}
            onClick={() => {
              expand(false);
              choose(tab === key ? null : key);
              turn(0);
            }}
          >
            <Icon />
            {label}
          </Button>
        ))}
        {tab && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Raporu yenile", "Reload report")}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className={query.isFetching ? "animate-spin" : ""} />
          </Button>
        )}
      </div>
      {tab && (
        <div className="mt-5 space-y-4 border-t pt-4 text-sm">
          {query.isError ? (
            <p role="alert">
              {t("Rapor alınamadı. Yeniden dene.", "Report unavailable. Try again.")}
            </p>
          ) : query.isPending ? (
            <p role="status">{t("Rapor hazırlanıyor…", "Preparing report…")}</p>
          ) : null}
          {tab === "growth" && (
            <>
              <div className="flex flex-wrap gap-1">
                {(["day", "week", "month"] as const).map((v, i) => (
                  <Button
                    size="sm"
                    key={v}
                    variant={step === v ? "secondary" : "ghost"}
                    aria-pressed={step === v}
                    onClick={() => period(v)}
                  >
                    {(tr ? ["Günlük", "Haftalık", "Aylık"] : ["Daily", "Weekly", "Monthly"])[i]}
                  </Button>
                ))}
              </div>
              {data?.series && (
                <>
                  <div className="grid gap-5 xl:grid-cols-2">
                    {(["active", "joined"] as const).map((k) => {
                      const max = Math.max(1, ...data.series!.map((p) => p[k] ?? 0));
                      return (
                        <div className="min-w-0" key={k}>
                          <h3 className="font-display text-lg">
                            {k === "active"
                              ? t("Aktif üyeler", "Active members")
                              : t("Yeni kayıtlar", "Sign-ups")}
                          </h3>
                          <div className="mt-3 grid grid-cols-12 gap-1">
                            {data.series!.map((p) => {
                              const d = localDate(p.day),
                                n = p[k],
                                label = d.toLocaleDateString(tr ? "tr-TR" : "en-GB", {
                                  month: "short",
                                  year: "numeric",
                                  ...(step !== "month" ? { day: "numeric" as const } : {}),
                                });
                              return (
                                <div
                                  key={p.day}
                                  title={label + " · " + (n ?? "—")}
                                  className="flex flex-col items-center text-[10px] tabular-nums"
                                >
                                  <div className="flex h-28 w-full flex-col justify-end items-center gap-1 border-b">
                                    <b>{n ?? "—"}</b>
                                    <div
                                      className={
                                        "w-4/5 max-w-8 rounded-t-md " +
                                        (k === "active" ? "bg-primary" : "bg-gold")
                                      }
                                      style={{ height: n ? Math.max(3, (84 * n) / max) : 0 }}
                                    />
                                  </div>
                                  <span className="mt-2 text-muted-foreground [writing-mode:vertical-rl]">
                                    {label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "İstanbul saati. Her üye dönem başına bir kez sayılır. Kayıtlar mevcut hesaplara göre hesaplanır. Son dönem devam ediyor. Aktivite ölçüm başlangıcı",
                      "Istanbul time. Unique members per period. Sign-ups count existing accounts. The last period is ongoing. Activity tracking began",
                    )}{" "}
                    · {displayDate(data.since!, tr, "full")} · {t("— ölçüm yok", "— no data")}
                  </p>
                </>
              )}
            </>
          )}
          {tab === "films" && data?.watched && (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <Ranked title={t("En çok izlenen", "Most watched")} rows={data.watched} tr={tr} />
                <Ranked
                  title={t("En çok favorilenen", "Most favourited")}
                  rows={data.favorites ?? []}
                  tr={tr}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                {t(
                  "Farklı izleyici sayısı ve herkese açık profillerde paylaşılan favoriler. Diziler hariç.",
                  "Distinct viewers and favourites shared on public profiles. Movies only.",
                )}
              </p>
            </>
          )}
          {tab === "audit" && data?.audit && (
            <>
              <div className="divide-y">
                {!data.audit.length && t("İşlem yok", "No actions")}
                {data.audit.slice(0, 20).map((r, i) => (
                  <div key={i} className="space-y-1 py-3 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap justify-between gap-1">
                      <b>
                        {verbs[r.operation]?.[tr ? 0 : 1] ??
                          (r.operation.startsWith("restriction/")
                            ? t("Hesap kısıtlaması", "Account restriction") +
                              " · " +
                              r.operation.split("/")[1] +
                              t(" gün", " days")
                            : r.operation)}
                      </b>
                      <small className="text-muted-foreground">
                        {displayDate(r.at_time, tr, "stamp")}
                      </small>
                    </div>
                    <p>
                      {r.moderator ? "@" + r.moderator : (r.actor ?? "—")}
                      {r.target && " → " + (r.subject ? "@" + r.subject + " · " : "") + r.target}
                    </p>
                    {r.reason && <p className="text-muted-foreground">{r.reason}</p>}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" disabled={!page} onClick={() => turn(page - 1)}>
                  {t("Önceki", "Previous")}
                </Button>
                {page + 1}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.audit.length <= 20}
                  onClick={() => turn(page + 1)}
                >
                  {t("Sonraki", "Next")}
                </Button>
              </div>
            </>
          )}
          {tab === "health" && h && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={query.isFetching}
                  onClick={() => (extended ? void query.refetch() : expand(true))}
                >
                  {t("Tüm servis testlerini çalıştır", "Run all service checks")}
                </Button>
                {extended && (
                  <Button variant="outline" size="sm" onClick={() => expand(false)}>
                    {t("Temel izlemeye dön", "Resume basic monitoring")}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob(
                        [
                          JSON.stringify(
                            {
                              checked: h.checked,
                              checks: h.checks,
                              windows: h.windows,
                              extended: h.extended,
                            },
                            null,
                            2,
                          ),
                        ],
                        { type: "application/json" },
                      ),
                    );
                    const a = document.createElement("a");
                    a.download = "CineLog-report.json";
                    a.href = url;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  {t("Rapor indir", "Download report")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Geniş test, üç özel depoda geçici dosya yazıp okur ve kaldırır. Otomatik yenileme bu sırada durur.",
                  "Extended checks write, read and remove temporary files in three private buckets. Auto-refresh pauses during this mode.",
                )}
              </p>
              <SystemHealthPanel
                health={h}
                tr={tr}
                refreshing={query.isFetching}
                auto={auto}
                setAuto={setAuto}
              />
              <h3 className="font-display text-lg">{t("Veri bütünlüğü", "Data integrity")}</h3>
              <p>
                {t("Temizlik bekleyen hesap", "Accounts pending cleanup")} ·{" "}
                {h.queued ?? t("Ölçülemedi", "Unavailable")}
              </p>
              <p>
                {t("Ana gönderisi bulunamayan işlem kayıtları", "Actions without a parent post")} ·{" "}
                {h.detached ?? t("Ölçülemedi", "Unavailable")}
                {h.detached === 500 ? "+" : ""}
              </p>
              {!!h.items?.length && (
                <details className="rounded-xl border p-3">
                  <summary className="cursor-pointer">
                    {t("Kayıtları görüntüle", "View records")} · {h.items.length}
                  </summary>
                  <p className="my-3 text-xs text-muted-foreground">
                    {t(
                      "Ana gönderisi çöp kutusunda olanlara dokunulmaz. Tanınan işlemler ilk tespitten en az 7 gün sonraki panel kontrolünde otomatik temizlenir. Elle temizlik beklemez.",
                      "Posts in trash are protected. Recognized actions are cleaned on a panel check at least 7 days after detection. Manual cleanup is immediate.",
                    )}
                  </p>
                  <ul className="max-h-64 overflow-y-auto">
                    {h.items.map((item, i) => (
                      <li className="border-t py-2" key={i}>
                        {t("Gönderi", "Post")} {item.group} ·{" "}
                        {
                          {
                            like: t("Beğeni", "Like"),
                            heart: t("Yorum beğenisi", "Comment like"),
                            vote: t("Oy", "Vote"),
                            comment: t("Yanıt", "Reply"),
                            other: t("Diğer", "Other"),
                          }[item.kind]
                        }{" "}
                        · {displayDate(item.created, tr, "stamp")}
                        {item.kind !== "other" && (
                          <p className="text-xs text-muted-foreground">
                            {t("En erken temizlik", "Eligible from")} ·{" "}
                            {displayDate(item.eligible, tr, "stamp")}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {!!h.detached && h.version && (
                <Confirm
                  trigger={
                    <Button variant="outline">
                      <Trash2 />
                      {t("Kayıtları temizle", "Clear orphan records")}
                    </Button>
                  }
                  title={t("Kalıcı olarak temizle", "Permanently clear")}
                  danger
                  description={
                    h.detached +
                    " · " +
                    t(
                      "Gönderisi kalıcı silinmiş yanıtlar, beğeniler ve oylar silinir. Çöp kutusundaki gönderiler korunur. Geri alınamaz.",
                      "Deletes replies, likes and votes for permanently removed posts. Posts still in trash are protected. This cannot be undone.",
                    )
                  }
                  action={() => run({ data: { op: "cleanup", version: h.version! } })}
                />
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
