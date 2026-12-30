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
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined" && typeof ResizeObserver !== "undefined") {
    // TanStack restores immediately. Retry clipped positions while async lists grow.
    const positions = new Map<string, { y: number; panels: Map<string, number> }>();
    let cancel = () => {};
    router.subscribe("onBeforeNavigate", ({ fromLocation }) => {
      cancel();
      const key = fromLocation?.state.__TSR_key;
      if (!key) return;
      const panels = new Map<string, number>();
      document.querySelectorAll<HTMLElement>("[data-resume]").forEach((el) => {
        if (el.scrollTop) panels.set(el.dataset["resume"]!, el.scrollTop);
      });
      if (positions.size >= 80) positions.delete(positions.keys().next().value!);
      positions.set(key, { y: window.scrollY, panels });
    });
    router.subscribe("onRendered", ({ toLocation }) => {
      cancel();
      const saved = positions.get(toLocation.state.__TSR_key ?? "");
      if (!saved || (!saved.y && !saved.panels.size)) return;
      let frame = 0,
        timeout = 0;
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
          el.scrollTop = goal;
          if (Math.abs(el.scrollTop - goal) < 2) pending.delete(name);
        });
        if (!y && !pending.size) cancel();
      };
      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(restore);
      };
      const resize = new ResizeObserver(schedule);
      const mutation = new MutationObserver(schedule);
      const events = ["touchstart", "wheel", "pointerdown", "keydown"];
      cancel = () => {
        cancelAnimationFrame(frame);
        clearTimeout(timeout);
        resize.disconnect();
        mutation.disconnect();
        events.forEach((event) => window.removeEventListener(event, cancel, true));
      };
      events.forEach((event) =>
        window.addEventListener(event, cancel, { capture: true, passive: true }),
      );
      resize.observe(document.body);
      mutation.observe(document.body, { childList: true, subtree: true });
      timeout = window.setTimeout(cancel, 6000);
      schedule();
    });
  }
  return router;
};
