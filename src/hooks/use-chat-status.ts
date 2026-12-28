import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { signalStatus, type ChatStatus } from "@/lib/chat.functions";
import type { Room } from "@/lib/social";

export function useChatStatus(r: Room, local: boolean, tr: boolean) {
  const room = r.id;
  const enabled = local && r.state === "active" && !r.restricted;
  const signal = useServerFn(signalStatus);
  const edit = useRef<(value: boolean) => void>(() => {});
  const [live, setLive] = useState<Record<string, { online: number; typing: number }>>({});
  useEffect(() => {
    if (!enabled) return;
    const send = (type: ChatStatus["type"]) =>
      void signal({ data: { room, type } }).catch(() => undefined);
    let last = 0;
    let timer: number | undefined;
    function stop() {
      window.clearTimeout(timer);
      if (last) send("idle");
      last = 0;
    }
    edit.current = (value) => {
      if (!value || document.hidden) return stop();
      const now = Date.now();
      if (!last || now - last >= 2500) {
        last = now;
        send("typing");
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(stop, 3200);
    };
    function receive(event: Event) {
      const data = (event as CustomEvent<ChatStatus & { from: string }>).detail;
      if (data.room !== room || document.hidden) return;
      const now = Date.now();
      setLive((prev) => ({
        ...prev,
        [data.from]: {
          online: now + 45000,
          typing:
            data.type === "typing"
              ? now + 5500
              : data.type === "idle"
                ? 0
                : (prev[data.from]?.typing ?? 0),
        },
      }));
    }
    function probe() {
      if (!document.hidden) send("probe");
      else stop();
    }
    window.addEventListener("cinelog-status", receive);
    document.addEventListener("visibilitychange", probe);
    probe();
    const retry = setTimeout(probe, 3000);
    const refresh = setInterval(probe, 25000);
    const expire = setInterval(() => {
      const now = Date.now();
      setLive((prev) => {
        if (!Object.values(prev).some((x) => x.online <= now || (x.typing && x.typing <= now)))
          return prev;
        return Object.fromEntries(
          Object.entries(prev)
            .filter(([, x]) => x.online > now)
            .map(([k, x]) => [k, { ...x, typing: x.typing > now ? x.typing : 0 }]),
        );
      });
    }, 750);
    return () => {
      stop();
      edit.current = () => {};
      clearInterval(refresh);
      clearInterval(expire);
      clearTimeout(retry);
      window.removeEventListener("cinelog-status", receive);
      document.removeEventListener("visibilitychange", probe);
    };
  }, [room, enabled, signal]);
  const members = r.group ? r.members : r.peer ? [r.peer] : r.members;
  const online = members.filter((m) => enabled && live[m.id]?.online);
  const names = online.filter((m) => live[m.id]?.typing).map((m) => m.name || m.username);
  const label = names.length
    ? r.group
      ? names.join(", ") + (tr ? " yazıyor…" : names.length === 1 ? " is typing…" : " are typing…")
      : tr
        ? "Yazıyor…"
        : "Typing…"
    : online.length
      ? r.group
        ? online.length + (tr ? " çevrimiçi" : " online")
        : tr
          ? "Çevrimiçi"
          : "Online"
      : "";
  return { label, typing: (value: boolean) => edit.current(value) };
}
