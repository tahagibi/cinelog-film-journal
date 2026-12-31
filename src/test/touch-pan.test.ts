import { it, expect } from "vitest";
import { guardTouchPans } from "@/lib/touch-pan";
it("lets a finger pan across a button without triggering it, preserving subsequent taps and keys", () => {
  const stop = guardTouchPans();
  const button = document.body.appendChild(document.createElement("button"));
  const send = (type: string, y: number) =>
    button.dispatchEvent(
      Object.assign(
        new MouseEvent(type, { clientY: y, bubbles: true, cancelable: true, detail: 1 }),
        { pointerType: "touch", pointerId: 1 },
      ),
    );
  try {
    send("pointerdown", 100);
    expect(send("pointermove", 70)).toBe(true);
    send("pointerup", 99);
    expect(send("click", 99)).toBe(false);
    send("pointerdown", 100);
    send("pointercancel", 99);
    expect(
      button.dispatchEvent(new MouseEvent("click", { detail: 0, cancelable: true, bubbles: true })),
    ).toBe(true);
    send("pointerdown", 98);
    send("pointerup", 99);
    expect(send("click", 99)).toBe(true);
  } finally {
    button.remove();
    stop();
  }
});
