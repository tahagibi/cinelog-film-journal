import { useEntryState } from "@/hooks/use-entry-state";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Heart } from "lucide-react";

export function InteractiveCard({
  children,
  className,
  open,
  toggle,
  liked,
  reduced,
}: {
  children: ReactNode;
  className: string;
  open: (() => void) | null;
  toggle: (() => void) | null;
  liked: boolean;
  reduced: boolean;
}) {
  const timer = useRef<number | null>(null);
  const [pulse, setPulse] = useState<{ x: number; y: number; add: boolean } | null>(null);
  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => {
    const stop = () => cancel();
    window.addEventListener("scroll", stop, true);
    return () => {
      stop();
      window.removeEventListener("scroll", stop, true);
    };
  }, []);
  return (
    <article
      className={"relative touch-manipulation " + (open ? "cursor-pointer " : "") + className}
      onClick={(event) => {
        const el = event.target;
        const card = event.currentTarget;
        if (
          !(el instanceof Element) ||
          el.closest("article") !== card ||
          el.closest(
            "a,button,input,textarea,select,label,form,[role=button],[role=slider],summary,[data-card-control]",
          ) ||
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          cancel();
          return;
        }
        // Two click events work for both touch taps and mouse clicks.
        if (timer.current !== null) {
          cancel();
          if (!toggle) return;
          toggle();
          if (!reduced && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            const box = card.getBoundingClientRect();
            setPulse({
              x: Math.max(28, Math.min(box.width - 28, event.clientX - box.left)),
              y: Math.max(28, Math.min(box.height - 28, event.clientY - box.top)),
              add: !liked,
            });
          }
          return;
        }
        if (window.getSelection()?.toString()) return;
        timer.current = window.setTimeout(() => {
          timer.current = null;
          open?.();
        }, 320);
      }}
    >
      {children}
      {pulse && !reduced && (
        <span
          aria-hidden
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: pulse.x, top: pulse.y, margin: 0 }}
        >
          <Heart
            className={
              pulse.add
                ? "card-like size-12 fill-primary text-primary drop-shadow-lg"
                : "card-unlike size-12 text-foreground drop-shadow-lg"
            }
            onAnimationEnd={() => setPulse(null)}
          />
        </span>
      )}
    </article>
  );
}

export function CardText({
  resumeId,
  body,
  tr,
  full = false,
  hidden = false,
  className = "",
}: {
  resumeId?: string;
  body: string;
  tr: boolean;
  full?: boolean;
  hidden?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useEntryState("expanded." + resumeId, false);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || full || expanded || hidden) return;
    const measure = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [body, full, expanded, hidden]);
  return (
    <>
      <p
        ref={ref}
        aria-hidden={hidden}
        className={
          className +
          (!full && !expanded ? " line-clamp-5" : "") +
          (hidden ? " select-none blur-[6px]" : "")
        }
      >
        {hidden
          ? body
          : body
              .split(
                /((?<![\p{L}\p{N}_])(?:@[a-zA-Z0-9_]{3,24}|#[\p{L}\p{N}_]{1,90}))(?![\p{L}\p{N}_])/gu,
              )
              .map((v, i) =>
                i % 2 === 0 ? (
                  v
                ) : v[0] === "@" ? (
                  <Link
                    key={i}
                    className="font-medium underline underline-offset-2"
                    to="/u/$username"
                    params={{ username: v.slice(1).toLowerCase() }}
                  >
                    {v}
                  </Link>
                ) : (
                  <Link
                    key={i}
                    className="font-medium underline underline-offset-2"
                    to="/discover"
                    search={{ q: v }}
                  >
                    {v}
                  </Link>
                ),
              )}
      </p>
      {!full && !hidden && clipped && (
        <button
          type="button"
          aria-expanded={expanded}
          className="mt-1 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (tr ? "Daha az göster" : "Show less") : tr ? "Devamını göster" : "Show more"}
        </button>
      )}
    </>
  );
}
