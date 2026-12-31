// Native pans must remain passive. Suppress only a trailing synthetic click,
// including the case where scrolling moved a different control under the finger.
export function guardTouchPans() {
  let start: { x: number; y: number; id: number } | null = null;
  let moved = false,
    until = 0;
  const down = (e: PointerEvent) => {
    until = 0;
    moved = false;
    start =
      e.pointerType === "touch" || e.pointerType === "pen"
        ? { x: e.clientX, y: e.clientY, id: e.pointerId }
        : null;
  };
  const move = (e: PointerEvent) => {
    if (
      start &&
      e.pointerId === start.id &&
      Math.hypot(e.clientX - start.x, e.clientY - start.y) > 9
    )
      moved = true;
  };
  const finish = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    move(e);
    if (moved || e.type === "pointercancel") until = performance.now() + 500;
    start = null;
  };
  const click = (e: MouseEvent) => {
    if (!e.detail || performance.now() >= until) return;
    until = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const options = { capture: true, passive: true };
  document.addEventListener("pointerdown", down, options);
  document.addEventListener("pointermove", move, options);
  document.addEventListener("pointercancel", finish, options);
  document.addEventListener("pointerup", finish, options);
  document.addEventListener("click", click, true);
  return () => {
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("pointermove", move, true);
    document.removeEventListener("pointercancel", finish, true);
    document.removeEventListener("pointerup", finish, true);
    document.removeEventListener("click", click, true);
  };
}
