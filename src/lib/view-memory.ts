// Tab-scoped, bounded LRU. Keep full UI state in memory only.
export const viewLimit = 200;
const prefix = "cinelog-view-v1:";
const index = prefix + "keys";
type Position = { y: number; panels: [string, { x: number; y: number }][] };
type View = { position?: Position; fields?: Record<string, string | number | boolean> };
export function readView(key: string): View {
  try {
    return JSON.parse(sessionStorage.getItem(prefix + "page:" + key) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
export function writeView(key: string, patch: View) {
  if (!key) return;
  try {
    const keys: string[] = JSON.parse(sessionStorage.getItem(index) ?? "[]");
    const order = keys.filter((k) => k !== key);
    order.push(key);
    while (order.length > viewLimit) sessionStorage.removeItem(prefix + "page:" + order.shift());
    sessionStorage.setItem(index, JSON.stringify(order));
    sessionStorage.setItem(prefix + "page:" + key, JSON.stringify({ ...readView(key), ...patch }));
  } catch {
    /* Navigation still works without browser storage. */
  }
}
export function saveField(key: string, field: string, value: unknown) {
  // No search strings, drafts, message text, or server responses.
  if (
    !/^(tab$|profile-view\.(tab|year)|settings\.section|inbox\.(scope|date|kind|unread|filters|limit)|feed\.|diary\.|discover\.|journal\.(page|sort|score|genre|year)|search\.(genre$|tab$|open\.|expanded$)|pages\.[\w.-]+$|office\.tab|admin\.section\.)/.test(
      field,
    ) ||
    field.length > 110
  )
    return;
  if (typeof value !== "number" && typeof value !== "boolean" && typeof value !== "string") return;
  if (typeof value === "string" && value.length > 80) return;
  const fields = readView(key).fields ?? {};
  if (fields[field] === value) return;
  writeView(key, {
    fields: Object.fromEntries(Object.entries({ ...fields, [field]: value }).slice(-80)),
  });
}
let signedOut = false;
export function clearViews() {
  signedOut = true;
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
  } catch {
    /* unavailable */
  }
}
export function canSaveView() {
  return !signedOut;
}
