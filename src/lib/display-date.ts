// Calendar dates are local days, not midnight UTC instants.
export function localDate(value: string | Date) {
  if (value instanceof Date) return value;
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T12:00:00" : value);
}
export function dateKey(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function displayDate(
  value: string | Date,
  tr: boolean,
  mode: "short" | "full" | "time" | "stamp" = "short",
  now = new Date(),
) {
  const date = localDate(value);
  if (!Number.isFinite(date.getTime())) return "—";
  const locale = tr ? "tr-TR" : "en-GB";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const today = dateKey(date) === dateKey(now);
  const full = mode === "full" || mode === "stamp";
  const label =
    !full && today
      ? tr
        ? "Bugün"
        : "Today"
      : !full && dateKey(date) === dateKey(yesterday)
        ? tr
          ? "Dün"
          : "Yesterday"
        : date.toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            ...(full || date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
          });
  if (mode !== "time" && mode !== "stamp") return label;
  return (
    label +
    " · " +
    date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false })
  );
}
