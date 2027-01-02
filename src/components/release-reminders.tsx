import { Bell, BellRing, CalendarDays, Check, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useLang } from "@/lib/i18n";
import { useReleaseReminders } from "@/hooks/use-release-reminders";
import {
  canSchedule,
  istanbulDay,
  reminderDay,
  reminderLeads,
  type ReleaseReminder,
  type ReminderLead,
} from "@/lib/release-reminders";
import { Button } from "./ui/button";
import { ChoiceMenu } from "./choice-menu";

function formatted(day: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(day + "T00:00:00Z"),
  );
}
function leadLabel(lead: ReminderLead, tr: boolean) {
  return lead === 0
    ? tr
      ? "Vizyon günü"
      : "Release day"
    : lead === 1
      ? tr
        ? "1 gün önce"
        : "1 day before"
      : tr
        ? "1 hafta önce"
        : "1 week before";
}
export function ReleaseReminderControl({ id, release }: { id: number; release: string | null }) {
  const { lang } = useLang(),
    tr = lang === "tr";
  const { rows, query, change } = useReleaseReminders();
  const saved = rows.find((r) => r.tmdb_id === id);
  const [choice, setChoice] = useState<ReminderLead | null>(null);
  const lead = choice ?? saved?.lead_days ?? 0;
  const day = istanbulDay();
  const date = release;
  const eligible = canSchedule(date, lead, day);
  const available = canSchedule(date, 0, day);
  if (!available && !saved) return null;
  const busy = change.isPending || query.isPending;
  return (
    <section
      className="rounded-2xl border bg-card p-4 space-y-3"
      aria-label={tr ? "Vizyon hatırlatıcısı" : "Release reminder"}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-xl bg-primary/10 p-2 text-primary">
          <CalendarDays className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold">
            {tr ? "Türkiye vizyon tarihi" : "Türkiye theatrical release"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {date
              ? formatted(date, lang)
              : tr
                ? "Tarih henüz kesinleşmedi."
                : "Date not confirmed."}
          </p>
          {saved?.triggered_at ? (
            <p className="mt-1 text-sm text-primary">
              {tr ? "Hatırlatma gönderildi." : "Reminder delivered."}
            </p>
          ) : saved ? (
            <p className="mt-1 text-sm text-primary">
              {tr ? "Hatırlatma açık" : "Reminder active"} · {leadLabel(saved.lead_days, tr)}
            </p>
          ) : null}
        </div>
      </div>
      {query.isError && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{tr ? "Hatırlatmalar alınamadı." : "Reminders unavailable."}</span>
          <Button size="sm" variant="ghost" onClick={() => void query.refetch()}>
            {tr ? "Tekrar dene" : "Retry"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {available && !saved?.triggered_at && (
          <>
            <ChoiceMenu
              aria-label={tr ? "Hatırlatma zamanı" : "Reminder timing"}
              value={lead}
              disabled={busy}
              onValueChange={(v) => setChoice(Number(v) as ReminderLead)}
            >
              {reminderLeads.map((offset) => (
                <option key={offset} value={offset} disabled={!canSchedule(date, offset, day)}>
                  {leadLabel(offset, tr)}
                </option>
              ))}
            </ChoiceMenu>
            <Button
              size="sm"
              variant={saved ? "outline" : "default"}
              disabled={busy || query.isError || !eligible || (!!saved && saved.lead_days === lead)}
              aria-pressed={!!saved}
              onClick={() =>
                change.mutate(
                  { op: "save", id, lead },
                  {
                    onSuccess: () =>
                      toast.success(
                        tr ? "Vizyon hatırlatması kaydedildi." : "Release reminder saved.",
                      ),
                    onError: () =>
                      toast.error(
                        tr
                          ? "Hatırlatma kaydedilemedi. Tarihi kontrol edip tekrar dene."
                          : "Could not save reminder. Check the date and retry.",
                      ),
                  },
                )
              }
            >
              {saved ? <BellRing className="size-4" /> : <Bell className="size-4" />}
              {saved
                ? tr
                  ? "Hatırlatmayı güncelle"
                  : "Update reminder"
                : tr
                  ? "Bana hatırlat"
                  : "Remind me"}
            </Button>
          </>
        )}
        {saved && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              change.mutate(
                { op: "remove", id },
                {
                  onSuccess: () =>
                    toast.success(tr ? "Hatırlatma kaldırıldı." : "Reminder removed."),
                  onError: () =>
                    toast.error(tr ? "İşlem başarısız." : "Could not remove reminder."),
                },
              )
            }
          >
            <Trash2 className="size-4" />
            {tr ? "Kaldır" : "Remove"}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {tr
          ? "Hatırlatma, seçilen gün CineLog açıkken veya sonraki girişinde bildirimlerine düşer. Vizyon tarihleri TMDB'de değişebilir."
          : "Appears in CineLog notifications on the selected day while open, or on your next visit. TMDB release dates may change."}
      </p>
    </section>
  );
}

export function ReleaseReminderInbox({
  rows,
  read,
  remove,
  disabled,
}: {
  rows: ReleaseReminder[];
  read: (id: number) => void;
  remove: (id: number) => void;
  disabled: boolean;
}) {
  const { lang } = useLang(),
    tr = lang === "tr";
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">
        {tr ? "Vizyon hatırlatmaları" : "Release reminders"}
      </h3>
      {rows.map((r) => {
        const due = reminderDay(r.release_on, r.lead_days);
        const date = r.release_on
          ? formatted(r.release_on, lang)
          : tr
            ? "Tarih belirsiz"
            : "Date unknown";
        return (
          <article
            key={r.tmdb_id}
            className={
              "flex flex-wrap items-center gap-3 rounded-xl border p-3 " +
              (r.triggered_at && !r.read_at ? "border-primary/40 bg-primary/5" : "bg-card")
            }
          >
            <CalendarDays className="size-5 shrink-0 text-primary" />
            <Link
              to="/film/$ref"
              params={{ ref: "tmdb-" + r.tmdb_id }}
              onClick={() => {
                if (r.triggered_at && !r.read_at) read(r.tmdb_id);
              }}
              className="min-w-0 flex-1 hover:underline"
            >
              <strong className="block break-words text-sm">{r.title}</strong>
              <span className="block text-xs text-muted-foreground">
                {tr ? "Türkiye vizyonu" : "Türkiye release"} · {date}
              </span>
              <span className="block text-xs text-muted-foreground">
                {r.triggered_at
                  ? tr
                    ? "Hatırlatma zamanı geldi"
                    : "Your reminder is due"
                  : r.check_ok
                    ? due
                      ? leadLabel(r.lead_days, tr) + " · " + formatted(due, lang)
                      : tr
                        ? "Yeni tarih bekleniyor"
                        : "Waiting for a new date"
                    : tr
                      ? "Tarih kontrol ediliyor"
                      : "Checking release date"}
              </span>
            </Link>
            {r.triggered_at && !r.read_at && (
              <Button
                size="icon"
                variant="ghost"
                disabled={disabled}
                aria-label={tr ? "Okundu işaretle" : "Mark read"}
                onClick={() => read(r.tmdb_id)}
              >
                <Check className="size-4" />
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              disabled={disabled}
              aria-label={tr ? "Hatırlatmayı kaldır" : "Remove reminder"}
              onClick={() => remove(r.tmdb_id)}
            >
              <Trash2 className="size-4" />
            </Button>
          </article>
        );
      })}
    </section>
  );
}
