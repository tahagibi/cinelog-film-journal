import { useState } from "react";
import { BadgeContext } from "@/lib/badge-context";
import { Popover, PopoverAnchor, PopoverContent } from "./ui/popover";
import { useContext } from "react";
import { BadgeCheck, Shield } from "lucide-react";
import { OFFICIAL, ManageContext, type ManageTarget } from "@/lib/official";
import { useLang } from "@/lib/i18n";
import { DropdownMenuItem } from "./ui/dropdown-menu";
export function OfficialMark({ id }: { id?: string | null | undefined }) {
  const ids = useContext(BadgeContext);
  return id && (id === OFFICIAL || ids.has(id)) ? <Mark official={id === OFFICIAL} /> : null;
}
function Mark({ official }: { official: boolean }) {
  const tr = useLang().lang === "tr";
  const [open, set] = useState(false);
  const label = official
    ? tr
      ? "Resmî CineLog hesabı"
      : "Official CineLog account"
    : tr
      ? "Doğrulanmış hesap"
      : "Verified account";
  const message = official
    ? tr
      ? "Bu, CineLog’un resmî hesabıdır."
      : "This is CineLog’s official account."
    : tr
      ? "Bu hesap CineLog tarafından doğrulanmıştır."
      : "This account has been verified by CineLog.";
  return (
    <Popover open={open} onOpenChange={set}>
      <PopoverAnchor asChild>
        <span
          role="button"
          tabIndex={0}
          data-card-control
          aria-label={label}
          aria-expanded={open}
          className="relative inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full align-[-0.17em] outline-offset-2 before:absolute before:-inset-1"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") set(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") set(false);
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            set(true);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.stopPropagation();
              e.preventDefault();
              set(!open);
            } else if (e.key === "Escape") set(false);
          }}
        >
          <BadgeCheck aria-hidden className="size-4 fill-primary text-primary-foreground" />
        </span>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        sideOffset={8}
        collisionPadding={12}
        className="w-60 rounded-2xl border bg-card p-4 shadow-xl"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <BadgeCheck aria-hidden className="size-4 fill-primary text-primary-foreground" />
          {label}
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{message}</span>
      </PopoverContent>
    </Popover>
  );
}
export function ManageItem({ inline = false, ...item }: ManageTarget & { inline?: boolean }) {
  const open = useContext(ManageContext),
    tr = useLang().lang === "tr";
  if (!open) return null;
  const text = tr ? "Yönetici işlemleri" : "Admin actions";
  return inline ? (
    <button
      type="button"
      data-card-control
      className="inline-flex cursor-pointer items-center gap-1 text-xs"
      onClick={() => open(item)}
    >
      <Shield className="size-3" />
      {text}
    </button>
  ) : (
    <DropdownMenuItem onSelect={() => open(item)}>
      <Shield className="size-4" />
      {text}
    </DropdownMenuItem>
  );
}
