// Only accept shareable internal detail routes. Never carry auth fragments.
export function sharedPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\/(film|review)\/[a-zA-Z0-9_-]{1,160}\/?$/.test(value))
    return;
  return value;
}

export function afterLogin(search: string) {
  const next = new URLSearchParams(search).get("next");
  if (next === "/settings?section=help") return next;
  return sharedPath(next) ?? "/feed";
}
