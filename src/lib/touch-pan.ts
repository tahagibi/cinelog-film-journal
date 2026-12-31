// Observe the entire gesture without taking scrolling away from the browser.
// Touch events also cover WebViews that drop pointer events during native scrolling.
export function guardTouchPans() {
  let active: { x: number; y: number; id: number } | null = null;
  let moved = false,
    until = 0;
  const start = (x: number, y: number, id: number) => {
    active = { x, y, id };
    moved = false;
    until = 0;
  };
  const track = (x: number, y: number) => {
    if (active && Math.hypot(x - active.x, y - active.y) >= 6) moved = true;
  };
  const finish = (cancel: boolean) => {
    if (!active) return;
    if (moved || cancel) until = performance.now() + 600;
    active = null;
  };
  const pointer = (e: PointerEvent) => {
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    if (e.type === "pointerdown") {
      if (e.isPrimary !== false) start(e.clientX, e.clientY, e.pointerId);
      return;
    }
    if (active?.id !== e.pointerId) return;
    track(e.clientX, e.clientY);
    if (e.type !== "pointermove") finish(e.type === "pointercancel");
  };
  const touch = (e: TouchEvent) => {
    const point = e.changedTouches[0];
    if (e.type === "touchstart" && point) {
      if (e.touches.length === 1) start(point.clientX, point.clientY, -1);
      else moved = true;
      return;
    }
    if (point) track(point.clientX, point.clientY);
    if (e.type !== "touchmove") finish(e.type === "touchcancel");
  };
  const scroll = () => {
    if (active) moved = true;
  };
  const click = (e: MouseEvent) => {
    if (
      !e.detail ||
      performance.now() >= until ||
      ("pointerType" in e && e.pointerType === "mouse")
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const controller = new AbortController();
  const opts = { capture: true, passive: true, signal: controller.signal };
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const)
    document.addEventListener(type, pointer, opts);
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const)
    document.addEventListener(type, touch, opts);
  document.addEventListener("scroll", scroll, opts);
  document.addEventListener("click", click, { capture: true, signal: controller.signal });
  return () => controller.abort();
}
