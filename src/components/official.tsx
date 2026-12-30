import { useContext } from "react";
import { BadgeCheck, Shield } from "lucide-react";
import { OFFICIAL, ManageContext, type ManageTarget } from "@/lib/official";
import { useLang } from "@/lib/i18n";
import { DropdownMenuItem } from "./ui/dropdown-menu";
export function OfficialMark({ id }: { id: string }) {
  const tr = useLang().lang === "tr";
  return id === OFFICIAL ? (
    <BadgeCheck
      aria-label={tr ? "Resmî CineLog hesabı" : "Official CineLog"}
      className="inline size-4 shrink-0 fill-primary text-primary-foreground"
    />
  ) : null;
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
