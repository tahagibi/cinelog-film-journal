/** Builds a valid starting username (3-24 chars of a-z, 0-9, _) from a name or email. */
export function suggestUsername(
  nameOrEmail: string | null | undefined,
  userId: string,
  attempt = 0,
): string {
  const base = (nameOrEmail ?? "")
    .split("@")[0]!
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 16);
  const hex = userId.replace(/-/g, "");
  const suffix = hex.slice(attempt * 4, attempt * 4 + 4) || hex.slice(0, 4);
  return `${base || "member"}_${suffix}`;
}

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
