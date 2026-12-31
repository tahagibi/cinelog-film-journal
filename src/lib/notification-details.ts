import type { Notification } from "./social";
import { parseReply } from "./threads";

export function commentSource(n: Notification) {
  if (!["reply", "comment", "mention"].includes(n.kind)) return null;
  if (n.review) {
    const id = n.id.split(":")[1];
    if (id && /^[a-f0-9-]{36}$/i.test(id)) return { review: n.review, id, actor: n.actor.id };
  }
  if (n.post) {
    const key = n.id.startsWith("text:")
      ? n.id.split(":")[2]
      : n.id.startsWith("alert:")
        ? n.id.split(".")[3]
        : undefined;
    const action = key?.includes("_") ? key : n.actor.id + "_" + key;
    if (action.startsWith(n.actor.id + "_") && /^[a-f0-9-]{36}_[a-f0-9-]{36}$/i.test(action))
      return { post: n.post, action };
  }
  return null;
}
export function commentText(body: string, spoiler = false) {
  const text = parseReply(body).text.trim();
  if (spoiler || /^\[Spoiler\](?:\s|$)/i.test(text)) return { spoiler: true, text: "" };
  return { spoiler: false, text: text.length > 240 ? text.slice(0, 240) + "…" : text };
}
export function notificationGroup(created: string, now = new Date()) {
  const date = new Date(created);
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = (day(now) - day(date)) / 86400000;
  return days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3;
}
