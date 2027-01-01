import { readView, writeView, viewLimit, canSaveView } from "@/lib/view-memory";
import { CineLoading } from "@/components/cine-loading";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPendingComponent: CineLoading,
    defaultPendingMs: 160,
    defaultPendingMinMs: 0,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined" && typeof ResizeObserver !== "undefined") {
    // TanStack restores immediately. Retry clipped positions while async lists grow.
    type Offset = { x: number; y: number };
    const positions = new Map<string, { y: number; panels: Map<string, Offset> }>();
    let cancel = () => {};
    function capture(key?: string) {
      if (!key || !canSaveView()) return;
      const panels = new Map<string, Offset>();
      document.querySelectorAll<HTMLElement>("[data-resume]").forEach((el) => {
        const name = el.dataset["resume"]!;
        if (el.scrollTop || el.scrollLeft || name === "messages")
          panels.set(name, { x: el.scrollLeft, y: el.scrollTop });
      });
      positions.delete(key);
      if (positions.size >= viewLimit) positions.delete(positions.keys().next().value!);
      positions.set(key, { y: window.scrollY, panels });
      writeView(key, { position: { y: window.scrollY, panels: [...panels] } });
    }
    const saveCurrent = () => capture(window.history.state?.__TSR_key);
    window.addEventListener("pagehide", saveCurrent);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveCurrent();
    });
    router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
      cancel();
      if (fromLocation?.state.__TSR_key !== toLocation.state.__TSR_key)
        capture(fromLocation?.state.__TSR_key);
    });
    router.subscribe("onRendered", ({ toLocation }) => {
      cancel();
      const key = toLocation.state.__TSR_key ?? "";
      const saved = positions.get(key) ?? readView(key).position;
      if (
        !saved ||
        (!saved.y && !(Array.isArray(saved.panels) ? saved.panels.length : saved.panels.size))
      )
        return;
      let frame = 0;
      let y = saved.y;
      const pending = new Map(saved.panels);
      const restore = () => {
        if (y) {
          window.scrollTo({ top: y, behavior: "instant" });
          if (Math.abs(window.scrollY - y) < 2) y = 0;
        }
        document.querySelectorAll<HTMLElement>("[data-resume]").forEach((el) => {
          const name = el.dataset["resume"]!,
            goal = pending.get(name);
          if (goal === undefined) return;
          resize.observe(el);
          el.scrollTo({ top: goal.y, left: goal.x, behavior: "instant" });
          if (Math.abs(el.scrollTop - goal.y) < 2 && Math.abs(el.scrollLeft - goal.x) < 2)
            pending.delete(name);
        });
        if (!y && !pending.size) cancel();
      };
      const schedule = () => {
        if (!frame)
          frame = requestAnimationFrame(() => {
            frame = 0;
            restore();
          });
      };
      const resize = new ResizeObserver(schedule);
      const mutation = new MutationObserver(schedule);
      const events = ["touchstart", "wheel", "pointerdown", "keydown"];
      cancel = () => {
        cancelAnimationFrame(frame);

        resize.disconnect();
        document.removeEventListener("load", schedule, true);
        mutation.disconnect();
        events.forEach((event) => window.removeEventListener(event, cancel, true));
      };
      events.forEach((event) =>
        window.addEventListener(event, cancel, { capture: true, passive: true }),
      );
      document.addEventListener("load", schedule, true);
      resize.observe(document.body);
      mutation.observe(document.body, { childList: true, subtree: true });
      // Stay armed for slow pages until the target is reached, user input or navigation.
      schedule();
    });
  }
  return router;
};
