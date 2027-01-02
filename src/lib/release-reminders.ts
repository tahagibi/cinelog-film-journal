export const reminderLeads = [0, 1, 7] as const;
export type ReminderLead = (typeof reminderLeads)[number];
export type ReleaseDateRow = {
  iso_3166_1: string;
  release_dates: { type?: number; release_date?: string; certification?: string }[];
};
export type ReleaseReminder = {
  tmdb_id: number;
  title: string;
  release_on: string | null;
  lead_days: ReminderLead;
  checked_at: string;
  check_ok: boolean;
  triggered_at: string | null;
  read_at: string | null;
};

export function istanbulDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return get("year") + "-" + get("month") + "-" + get("day");
}
export function dayOnly(input?: string | null) {
  const value = input?.slice(0, 10);
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? value
    : null;
}
// Prefer general theatrical release. Never silently substitute an international, festival or digital date.
export function turkishRelease(results: ReleaseDateRow[] = []) {
  const rows = results.filter((r) => r.iso_3166_1 === "TR").flatMap((r) => r.release_dates);
  for (const kind of [3, 2]) {
    const dates = rows
      .filter((r) => r.type === kind)
      .map((r) => dayOnly(r.release_date))
      .filter((d): d is string => !!d)
      .sort();
    if (dates.length) return dates[0]!;
  }
  return null;
}
export function reminderDay(release: string | null, lead: ReminderLead) {
  const valid = dayOnly(release);
  if (!valid) return null;
  return new Date(Date.parse(valid + "T00:00:00Z") - lead * 86400000).toISOString().slice(0, 10);
}
export function canSchedule(release: string | null, lead: ReminderLead, today: string) {
  const due = reminderDay(release, lead);
  return !!due && !!release && release >= today && due >= today;
}
export function checkedToday(row: ReleaseReminder, now: Date) {
  const checked = new Date(row.checked_at);
  return Number.isFinite(+checked) && istanbulDay(checked) === istanbulDay(now);
}
export function needsReleaseCheck(row: ReleaseReminder, now: Date) {
  if (row.triggered_at) return false;
  const age = +now - Date.parse(row.checked_at);
  // Failed TMDB checks retry hourly; healthy rows revalidate after the Turkish date changes.
  return row.check_ok ? !checkedToday(row, now) : !Number.isFinite(age) || age >= 3600000;
}
export function shouldTrigger(row: ReleaseReminder, now: Date) {
  const due = reminderDay(row.release_on, row.lead_days);
  return (
    !row.triggered_at && row.check_ok && checkedToday(row, now) && !!due && due <= istanbulDay(now)
  );
}
