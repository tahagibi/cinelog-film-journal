import type { Notification } from "./social";

export type Archive = { items: Notification[]; removed: string[] };
export const emptyArchive: Archive = { items: [], removed: [] };
export type Change =
  | {
      incoming: Omit<Notification, "read">[];
      legacy: string[];
      remote?: { read: string[]; removed: string[] };
    }
  | { read: string[] }
  | { remove: string };

export function mergeArchive(previous: Archive, change: Change): Archive {
  if ("remove" in change)
    return {
      removed: [...new Set([...previous.removed, change.remove])],
      items: previous.items.filter((n) => n.id !== change.remove),
    };
  if ("read" in change) {
    const ids = new Set(change.read);
    return {
      ...previous,
      items: previous.items.map((n) => (ids.has(n.id) ? { ...n, read: true } : n)),
    };
  }
  const removed = new Set([...previous.removed, ...(change.remote?.removed ?? [])]);
  const read = new Set([...change.legacy, ...(change.remote?.read ?? [])]);
  const items = new Map(previous.items.map((n) => [n.id, n]));
  for (const n of change.incoming) {
    if (!removed.has(n.id))
      items.set(n.id, { ...n, read: !!items.get(n.id)?.read || read.has(n.id) });
  }
  return {
    removed: [...removed],
    items: [...items.values()]
      .filter((n) => !removed.has(n.id))
      .map((n) => (read.has(n.id) ? { ...n, read: true } : n))
      .sort((a, b) => Date.parse(b.created) - Date.parse(a.created)),
  };
}

// Serialize read/modify/write operations across tabs. Only event metadata is kept.
export async function archiveFor(owner: string, change?: Change): Promise<Archive> {
  if (!owner) throw Error("Missing account");
  if (retired.has(owner)) return emptyArchive;
  if (typeof indexedDB === "undefined") {
    const key = "cinelog-alerts:" + owner;
    const old = JSON.parse(localStorage.getItem(key) ?? "null") ?? emptyArchive;
    if (!change) return old;
    const next = mergeArchive(old, change);
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  }
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("cinelog-alerts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("accounts");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (retired.has(owner)) {
        db.close();
        resolve(emptyArchive);
        return;
      }
      const tx = db.transaction("accounts", change ? "readwrite" : "readonly");
      const store = tx.objectStore("accounts");
      let next = emptyArchive;
      const get = store.get(owner);
      get.onsuccess = () => {
        next = get.result ?? emptyArchive;
        if (change) {
          next = mergeArchive(next, change);
          store.put(next, owner);
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(next);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

// Prevent a late reply from recreating a deleted account's archive.
const retired = new Set<string>();
export async function clearNotificationArchive(owner: string) {
  if (!owner) return;
  retired.add(owner);
  try {
    localStorage.removeItem("cinelog-alerts:" + owner);
  } catch {
    /* Storage disabled. */
  }
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("cinelog-alerts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("accounts");
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(Error("Storage busy"));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("accounts", "readwrite");
      tx.objectStore("accounts").delete(owner);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
