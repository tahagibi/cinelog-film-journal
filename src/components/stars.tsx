import { useLang } from "@/lib/i18n";
import { useState, type KeyboardEvent, type MouseEvent } from "react";

import { starsLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Read-only star rating; half stars are drawn by clipping the gold layer. */
export function Stars({ value, className }: { value: number; className?: string }) {
  const tr = useLang().lang === "tr";
  const pct = Math.max(0, Math.min(5, value)) * 20;
  return (
    <span
      role="img"
      aria-label={tr ? value.toLocaleString("tr") + " yıldız" : starsLabel(value)}
      className={cn(
        "relative inline-block whitespace-nowrap leading-none tracking-[0.08em]",
        className,
      )}
    >
      <span aria-hidden className="text-gold/25">
        ★★★★★
      </span>
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 overflow-hidden text-gold"
        style={{ width: `${pct}%` }}
      >
        ★★★★★
      </span>
    </span>
  );
}

type StarInputProps = {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  /** Allow half stars (film ratings). Review "helpful" ratings are whole stars. */
  half?: boolean;
  disabled?: boolean;
  className?: string;
};

/** A star rating control. Click a star to set it, click the same value again to clear; arrow keys step. */
export function StarInput({
  value,
  onChange,
  label,
  half = false,
  disabled = false,
  className,
}: StarInputProps) {
  const tr = useLang().lang === "tr";
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const step = half ? 0.5 : 1;

  const pick = (e: MouseEvent<HTMLSpanElement>, n: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return half && e.clientX - rect.left < rect.width / 2 ? n - 0.5 : n;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const current = value ?? 0;
    let next: number | undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = Math.min(5, current + step);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = current - step;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 5;
    if (next === undefined) return;
    e.preventDefault();
    onChange(next <= 0 ? null : next);
  };

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value ?? 0}
      aria-valuetext={
        value
          ? tr
            ? value.toLocaleString("tr") + " yıldız"
            : starsLabel(value)
          : tr
            ? "Puan verilmedi"
            : "Not rated"
      }
      aria-disabled={disabled}
      onKeyDown={onKeyDown}
      onMouseLeave={() => setHover(null)}
      className={cn(
        "inline-flex select-none items-center gap-[0.08em] rounded-sm leading-none",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = shown >= n ? 100 : shown >= n - 0.5 ? 50 : 0;
        return (
          <span
            key={n}
            data-star={n}
            onMouseMove={(e) => setHover(pick(e, n))}
            onClick={(e) => {
              const v = pick(e, n);
              onChange(v === value ? null : v);
            }}
            className="relative cursor-pointer py-1.5"
          >
            <span className="text-gold/25">★</span>
            <span
              className="absolute inset-y-1.5 left-0 overflow-hidden text-gold"
              style={{ width: `${fill}%` }}
            >
              ★
            </span>
          </span>
        );
      })}
    </div>
  );
}
