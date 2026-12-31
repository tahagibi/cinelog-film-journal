import { useRef, useState, type PointerEvent } from "react";

// Radix opens on pointer-down. Wait for a browser-confirmed tap on touch screens
// so a native pan can cancel the gesture before the menu locks scrolling.
export function useTapMenu() {
  const [open, onOpenChange] = useState(false);
  const touch = useRef(false);
  return {
    root: { open, onOpenChange },
    trigger: {
      onPointerDownCapture: (e: PointerEvent<HTMLButtonElement>) => {
        touch.current = e.pointerType === "touch" || e.pointerType === "pen";
        if (touch.current) e.stopPropagation();
      },
      onPointerCancel: () => {
        touch.current = false;
      },
      onClick: () => {
        if (touch.current) {
          touch.current = false;
          onOpenChange((current) => !current);
        }
      },
    },
  };
}
