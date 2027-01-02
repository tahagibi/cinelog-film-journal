export function strength(p: string) {
  if (p.length < 8) return 0;
  const types = [/[a-zçığüşö]/, /[A-ZÇİĞÜŞÖ]/, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(p)).length;
  if (new Set(p).size < 5) return 1;
  return p.length >= 14 && (types >= 3 || p.length >= 20)
    ? 3
    : p.length >= 11 && types >= 2
      ? 2
      : 1;
}
type Session = { is_current: boolean; platform: string; browser: string; started: string | null };
export function recentLogins(rows: Session[], since: number) {
  const now = Date.now();
  return rows.filter(
    (r) =>
      !r.is_current &&
      r.started &&
      Date.parse(r.started) > since &&
      Date.parse(r.started) <= now + 60000,
  );
}
export function factorExpiry(methods: unknown) {
  if (!Array.isArray(methods)) return 0;
  const timestamps = methods
    .filter(
      (a) =>
        a &&
        /^(mfa\/)?(totp|phone|webauthn|recovery_code)$/.test(a.method) &&
        Number.isFinite(a.timestamp),
    )
    .map((a) => Number(a.timestamp));
  return timestamps.length ? Math.max(...timestamps) * 1000 + 90 * 86400000 : 0;
}
