import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Messages } from "./messages";

declare module "@tanstack/react-router" {
  interface HistoryState {
    cineLogInbox?: boolean;
  }
}
export function MessagePage({ room }: { room: string }) {
  const router = useRouter();
  const pane = useRef<HTMLDivElement>(null);
  const preparing = useRef(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      const el = pane.current;
      if (!el) return;
      const keyboard = window.innerHeight - viewport.height > 130 && viewport.scale === 1;
      el.style.maxHeight = keyboard
        ? Math.max(160, viewport.height - parseFloat(getComputedStyle(el).top)) + "px"
        : "";
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, [room]);
  useEffect(() => {
    // A profile or shared link can enter a room without an inbox history entry.
    if (!room || router.state.location.state.cineLogInbox || preparing.current) return;
    preparing.current = true;
    void router
      .navigate({ to: "/feed", search: { tab: "messages" }, replace: true, resetScroll: false })
      .then(async () => {
        const loc = router.state.location;
        if (loc.pathname === "/feed" && loc.search.tab === "messages" && !loc.search.room)
          await router.navigate({
            to: "/feed",
            search: { tab: "messages", room },
            state: { cineLogInbox: true },
            resetScroll: false,
          });
      })
      .finally(() => {
        preparing.current = false;
      });
  }, [room, router]);
  function change(next: string) {
    if (next === room) return;
    if (!next && router.state.location.state.cineLogInbox) {
      router.history.back();
      return;
    }
    void router.navigate({
      to: "/feed",
      search: next ? { tab: "messages", room: next } : { tab: "messages" },
      state: next ? { cineLogInbox: true } : {},
      replace: !!room,
      resetScroll: false,
    });
  }
  return (
    <div
      ref={pane}
      data-chat-open={room ? "" : undefined}
      className="fixed inset-x-0 top-14 h-[calc(100svh-7.5rem-env(safe-area-inset-bottom))] overflow-hidden px-2 py-2 sm:p-4 lg:top-0 lg:left-[220px] lg:h-svh lg:p-6"
    >
      <Messages initial={room} onRoomChange={change} />
    </div>
  );
}
