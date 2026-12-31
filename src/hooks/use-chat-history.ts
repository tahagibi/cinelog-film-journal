import { useContext, useEffect, useRef, useState, type RefObject } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { readChat, changeChat } from "@/lib/chat.functions";
import { TitleContext } from "./use-film-names";
import { closeMatch } from "@/lib/journal";
import type { Room } from "@/lib/social";

export function useTitleMatches(refs: string[], term: string) {
  const loader = useContext(TitleContext);
  const key = JSON.stringify([...new Set(refs)]);
  const [titles, set] = useState<Record<string, string>>({});
  const enabled = !!term.trim();
  useEffect(() => {
    if (!loader || !enabled) return;
    let cancelled = false;
    const ids: string[] = JSON.parse(key);
    async function resolve() {
      for (let i = 0; i < ids.length && !cancelled; i += 6) {
        const batch = await Promise.all(
          ids
            .slice(i, i + 6)
            .filter((id) => /^(tmdb-(?:tv-)?\d{1,10}|[a-f\d-]{36})$/i.test(id))
            .map(async (id) => {
              const names = await loader!(id);
              return [id, [names?.primary, names?.secondary].join(" ")];
            }),
        );
        if (!cancelled && batch.length) set((old) => ({ ...old, ...Object.fromEntries(batch) }));
      }
    }
    void resolve();
    return () => {
      cancelled = true;
    };
  }, [loader, key, enabled]);
  return enabled
    ? [...new Set(refs)].filter((id) => closeMatch(titles[id] ?? "", term)).slice(0, 5000)
    : [];
}
export type HistoryKind = "all" | "media" | "films" | "photos";
export function useHistoryPages(
  id: string,
  user: string | null | undefined,
  enabled: boolean,
  term = "",
  kind: HistoryKind = "all",
  aliases: string[] = [],
) {
  const load = useServerFn(readChat);
  return useInfiniteQuery({
    queryKey: ["chat", user, "room", id, term, kind, aliases],
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      load({
        data: {
          room: id,
          limit: 30,
          ...(pageParam ? { before: pageParam } : {}),
          ...(term ? { term, aliases } : {}),
          kind,
        },
      }),
    getNextPageParam: (page) => page.before,
    refetchInterval: (q) =>
      term || kind !== "all" ? false : q.state.data?.pages.length === 1 ? 5000 : 30000,
    refetchIntervalInBackground: false,
    retry: false,
    gcTime: 0,
  });
}
export function joinPages(pages: Room[]) {
  const first = pages[0]!;
  if (pages.length === 1) return first;
  const ordered = [...pages].reverse();
  return {
    ...first,
    portraits: Object.assign({}, ...ordered.map((p) => p.portraits)),
    messages: ordered.flatMap((p) => p.messages),
  };
}

// A receipt advances through an entire prefix. Don't acknowledge while browsing old or filtered messages.
export function useVisibleReceipt(
  log: RefObject<HTMLDivElement | null>,
  room: Room,
  paused: boolean,
  user: string | null | undefined,
) {
  const write = useServerFn(changeChat);
  const qc = useQueryClient();
  const last = room.messages.at(-1)?.id;
  const id = room.id;
  const done = useRef("");
  const pending = room.state === "active" && !!room.unread;
  useEffect(() => {
    const root = log.current;
    if (!root || paused || !last || !pending || done.current === last) return;
    const node = root.querySelector<HTMLElement>('[id="message-' + last + '"]');
    if (!node) return;
    let cancelled = false,
      sending = false,
      timer = 0,
      delay = 450;
    function visible() {
      if (
        document.visibilityState !== "visible" ||
        !root ||
        !node ||
        !node.isConnected ||
        document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')
      )
        return false;
      const box = node.getBoundingClientRect(),
        frame = root.getBoundingClientRect();
      return (
        box.height > 0 &&
        box.width > 0 &&
        box.bottom <= Math.min(frame.bottom, window.innerHeight) + 1 &&
        box.bottom > Math.max(frame.top, 0) + Math.min(12, box.height / 2) &&
        box.right > 0 &&
        box.left < window.innerWidth
      );
    }
    function schedule() {
      window.clearTimeout(timer);
      if (!cancelled && !sending && done.current !== last && visible())
        timer = window.setTimeout(ack, delay);
    }
    async function ack() {
      if (cancelled || !visible()) return;
      sending = true;
      try {
        await write({ data: { action: "readRoom", room: id, through: last! } });
        done.current = last!;
        void qc.invalidateQueries({ queryKey: ["chat", user] });
      } catch {
        sending = false;
        delay = Math.min(15000, Math.max(1500, delay * 2));
        schedule();
      }
    }
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(schedule, { root, threshold: [0, 1] })
        : null;
    observer?.observe(node);
    root.addEventListener("scroll", schedule);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("online", schedule);
    const check = window.setInterval(() => {
      if (!sending && done.current !== last && delay === 450) schedule();
    }, 2500);
    schedule();
    return () => {
      cancelled = true;
      window.clearInterval(check);
      window.clearTimeout(timer);
      observer?.disconnect();
      root.removeEventListener("scroll", schedule);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("online", schedule);
    };
  }, [log, id, last, pending, paused, write, user, qc]);
}
