import { SessionNotice } from "./security-controls";
import { PrivacyLink } from "@/components/privacy-link";
import { verifyOpenSession } from "@/lib/account-sessions";
import { useReleaseReminders } from "@/hooks/use-release-reminders";
import { OfficialMark } from "./official";
import { useOfficialBoard } from "@/hooks/use-board";
import { Management } from "./management";

import { MemberGate } from "./bulletins";
import { ActivityPing } from "./community-tools";
import { DeviceServices } from "./device";
import { useChat } from "@/hooks/use-chat";
import { Brand } from "@/components/brand";
import { useActivity } from "@/hooks/use-activity";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { MobileActions } from "./mobile-actions";
import { useSocial } from "@/hooks/use-social";
import { useLibrary } from "@/hooks/use-library";
import { useServerFn } from "@tanstack/react-start";
import { TitleContext } from "@/hooks/use-film-names";
import { titleLoader } from "@/lib/film-names";
import { getFilmNames } from "@/lib/films.functions";
import { useMemo, useEffect } from "react";
import { Button } from "./ui/button";
import { Bell, Mail, BookmarkCheck } from "lucide-react";

import { Link, Outlet } from "@tanstack/react-router";
import { Bookmark, Compass, Film, Newspaper, Settings, User } from "lucide-react";

import { SignOutControl } from "@/components/auth-controls";
import { MemberAvatar } from "@/components/member-avatar";
import { useMe, usePendingRequests } from "@/hooks/use-me";

import { LangSwitch } from "@/components/language";
import { useLang } from "@/lib/i18n";

const NAV = [
  { to: "/feed", label: "Feed", icon: Newspaper },
  { to: "/vault", label: "My Vault", icon: Film },
  { to: "/watchlist", label: "Watchlist", icon: Bookmark },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/profile", label: "Profile", icon: User },
] as const;

function Wordmark() {
  return (
    <Link to="/feed" className="inline-flex items-center gap-2.5 rounded-sm">
      <Brand />
    </Link>
  );
}

export function AppShell() {
  return (
    <MemberGate>
      <MemberShell />
    </MemberGate>
  );
}
function MemberShell() {
  const { userId, user, profile, profileError } = useMe();
  useEffect(() => {
    if (!userId) return;
    let running = false;
    const verify = () => {
      if (document.hidden || running || !navigator.onLine) return;
      running = true;
      void verifyOpenSession()
        .catch(() => undefined)
        .finally(() => {
          running = false;
        });
    };
    verify();
    const interval = window.setInterval(verify, 120000);
    document.addEventListener("visibilitychange", verify);
    window.addEventListener("online", verify);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("online", verify);
    };
  }, [userId]);
  const requests = usePendingRequests();
  const { t } = useLang();
  const { state, tr } = useSocial(true);
  const { prefs } = useLibrary();
  const navigate = useNavigate();
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector('[role="dialog"]') ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        const trigger = Array.from(
          document.querySelectorAll<HTMLButtonElement>("[data-cinelog-search]"),
        ).find((el) => el.getClientRects().length);
        if (trigger) trigger.click();
        else
          void navigate({ to: "/discover" }).then(() =>
            document.querySelector<HTMLInputElement>('main input[type="search"]')?.focus(),
          );
      }
      if (e.key === "n") {
        e.preventDefault();
        void navigate({ to: "/feed", search: {}, hash: "compose" }).then(() =>
          document.querySelector<HTMLTextAreaElement>("#compose textarea")?.focus(),
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [navigate]);
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = prefs.large ? "112.5%" : "";
    root.classList.toggle("less-motion", prefs.motion);
    return () => {
      root.style.fontSize = "";
      root.classList.remove("less-motion");
    };
  }, [prefs.large, prefs.motion]);
  const activity = useActivity(!state.data && state.isError, true);
  const announcements = useOfficialBoard();
  const releaseAlerts = useReleaseReminders(true);
  const alerts =
    releaseAlerts.alerts.length +
    (announcements?.broadcasts?.filter((n) => n.unread).length ?? 0) +
    (announcements?.badgeNotice?.unread ? 1 : 0) +
    (announcements?.official?.filter((n) => n.unread).length ?? 0) +
    (state.data?.notifications ?? activity.items).filter((n) => !n.read).length;
  const inMessages = useRouterState({
    select: ({ location }) => location.pathname === "/feed" && location.search.tab === "messages",
  });
  const chat = useChat(true, inMessages);
  const unread =
    chat.unreadTotal ??
    chat.state.data?.rooms.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0) ??
    0;
  const extras = [
    {
      tab: "notifications",
      label: tr ? "Bildirimler" : "Notifications",
      icon: Bell,
      count: alerts,
    },
    { tab: "messages", label: tr ? "Mesajlar" : "Messages", icon: Mail, count: unread },
    { tab: "saved", label: tr ? "Kaydedilenler" : "Bookmarks", icon: BookmarkCheck, count: 0 },
  ];
  const pending = requests.data?.length ?? 0;
  const name = profile?.display_name ?? user?.name ?? user?.email ?? t("Member");
  const avatar = profile ? profile.avatar_url : (user?.image ?? null);

  const fetchNames = useServerFn(getFilmNames);
  const loadNames = useMemo(() => titleLoader((refs) => fetchNames({ data: refs })), [fetchNames]);
  return (
    <TitleContext.Provider value={loadNames}>
      <div className="grain min-h-screen">
        {userId && <SessionNotice key={userId} id={userId} />}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
        >
          {t("Skip to content")}
        </a>

        {/* Desktop sidebar */}
        <aside
          data-resume="sidebar"
          className="fixed inset-y-0 left-0 z-30 hidden w-[220px] flex-col overflow-y-auto border-r border-border bg-background/80 px-6 pb-6 pt-[38px] lg:flex"
        >
          <Wordmark />
          <nav aria-label={t("Main")} className="mt-[58px] flex flex-col gap-[5px]">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/feed", includeSearch: true }}
                className="flex h-10 items-center justify-between rounded-md border-l-2 border-transparent px-3 text-[15px] text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{
                  className:
                    "!border-primary bg-linear-to-r from-primary/25 to-primary/5 font-medium !text-foreground",
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{t(item.label)}</span>
                </span>
                {item.to === "/profile" && pending > 0 ? (
                  <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                    {pending}
                    <span className="sr-only"> {t("Follow requests")}</span>
                  </span>
                ) : null}
              </Link>
            ))}
            {extras.map((x) => (
              <Link
                key={x.tab}
                to="/feed"
                search={{ tab: x.tab }}
                activeProps={{
                  className:
                    "rounded-md bg-primary/10 font-semibold !text-foreground [&_svg]:text-primary",
                }}
                className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                <x.icon size={16} />
                {x.label}
                {!!x.count && (
                  <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">
                    {x.count}
                  </span>
                )}
              </Link>
            ))}
          </nav>
          <Button asChild className="my-5 shrink-0 rounded-full">
            <Link to="/feed" search={{}} hash="compose">
              {tr ? "Gönderi oluştur" : "Create post"}
            </Link>
          </Button>
          <div className="mt-auto space-y-3 border-t border-border pt-4">
            <LangSwitch />
            <Link
              to="/profile"
              aria-label={name + " · " + t("Profile")}
              className="flex min-w-0 items-center gap-2.5 rounded-md hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MemberAvatar name={name} src={avatar} className="size-8 text-xs" />
              <span className="min-w-0 truncate text-sm font-medium">{name}</span>
              <OfficialMark id={userId} />
            </Link>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
              <Link to="/settings" className="rounded-sm hover:text-foreground">
                {t("Settings")}
              </Link>
              <PrivacyLink area="menu" />
              <SignOutControl>
                <button type="button" className="cursor-pointer rounded-sm hover:text-foreground">
                  {t("Sign out")}
                </button>
              </SignOutControl>
            </div>
          </div>
        </aside>

        {/* Phone and tablet top bar */}
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-1 border-b border-border bg-background/90 px-2 sm:px-4 backdrop-blur-sm lg:hidden max-[520px]:[&_.font-display]:sr-only">
          <Wordmark />
          <MobileActions alerts={alerts} unread={unread} />
        </header>

        <main id="main" className="pb-24 lg:pb-0 lg:pl-[220px]">
          {userId && <ActivityPing key={"active-" + userId} />}
          {userId && <DeviceServices key={userId} me={userId} />}
          {profileError ? (
            <div
              role="alert"
              className="border-b border-primary/40 bg-primary/10 px-6 py-3 text-sm"
            >
              {t(
                "Your profile could not be loaded, so saving is unavailable. Reload the page to try again.",
              )}
            </div>
          ) : null}
          <Management>
            <Outlet />
          </Management>
        </main>

        {/* Phone and tablet bottom navigation */}
        <nav
          aria-label={t("Main")}
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
        >
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/feed", includeSearch: true }}
              className="relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground"
              activeProps={{ className: "!text-foreground font-medium [&_svg]:text-primary" }}
            >
              <item.icon className="size-5" aria-hidden />
              {t(item.label)}
              {item.to === "/profile" && pending > 0 ? (
                <span className="absolute right-[26%] top-2 size-2 rounded-full bg-primary">
                  <span className="sr-only">
                    {pending} {t("Follow requests")}
                  </span>
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
      </div>
    </TitleContext.Provider>
  );
}

/** Standard page frame for screens other than the feed. */
export function Page({
  title,
  emphasis,
  actions,
  children,
}: {
  title: React.ReactNode;
  emphasis?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[1060px] px-4 pb-12 pt-6 sm:px-10 lg:pt-[38px]">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[28px] font-semibold leading-tight">
          {title}
          {emphasis ? <em className="italic"> {emphasis}</em> : null}
        </h1>
        {actions}
      </div>
      {children}
    </div>
  );
}
