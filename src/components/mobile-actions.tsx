import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, BookmarkCheck, Mail, Settings } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { SearchButton } from "./search";

export function MobileActions({ alerts, unread }: { alerts: number; unread: number }) {
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const [searching, setSearching] = useState(false);
  const current = useRouterState({
    select: ({ location }) => {
      if (location.pathname === "/settings") return "settings";
      if (location.pathname === "/feed") return location.search.tab;
      return undefined;
    },
  });
  const items = [
    {
      tab: "notifications",
      label: tr ? "Bildirimler" : "Notifications",
      icon: Bell,
      count: alerts,
    },
    { tab: "saved", label: tr ? "Kaydedilenler" : "Bookmarks", icon: BookmarkCheck, count: 0 },
    { tab: "settings", label: t("Settings"), icon: Settings, count: 0 },
    { tab: "messages", label: tr ? "Mesajlar" : "Messages", icon: Mail, count: unread },
  ] as const;
  return (
    <div className="flex min-w-0 items-center gap-px min-[410px]:gap-1">
      <SearchButton compact onToggle={setSearching} />
      {items.map(({ tab, label, icon: Icon, count }) => {
        const active = !searching && current === tab;
        const destination =
          tab === "settings"
            ? { to: "/settings" as const }
            : { to: "/feed" as const, search: { tab } };
        return (
          <Link
            key={tab}
            {...destination}
            aria-label={count ? label + " (" + count + ")" : label}
            aria-current={active ? "page" : undefined}
            className={
              "relative inline-flex h-11 items-center justify-center rounded-full transition-colors " +
              (active
                ? "min-w-0 gap-1 bg-primary px-2 text-[12px] font-semibold text-primary-foreground min-[360px]:text-sm min-[410px]:gap-1.5 min-[410px]:px-3"
                : "w-[36px] shrink-0 hover:bg-accent min-[380px]:w-11")
            }
          >
            <Icon size={20} className="shrink-0" />
            {active && <span className="truncate">{label}</span>}
            {!!count && (
              <span
                aria-hidden
                className="absolute -right-0.5 -top-0.5 rounded-full border-2 border-background bg-foreground px-1 text-[11px] font-bold text-background"
              >
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
