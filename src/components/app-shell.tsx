import { useQuery } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { Bookmark, Compass, Film, LogOut, Newspaper, Settings, User } from "lucide-react";

import { SignOutControl } from "@/components/auth-controls";
import { MemberAvatar } from "@/components/member-avatar";
import { useMe } from "@/hooks/use-me";
import { pendingRequests } from "@/lib/api";
import { LangSwitch, useLang } from "@/lib/i18n";

const NAV = [
  { to: "/feed", label: "Feed", icon: Newspaper },
  { to: "/vault", label: "My Vault", icon: Film },
  { to: "/watchlist", label: "Watchlist", icon: Bookmark },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/profile", label: "Profile", icon: User },
] as const;

export function usePendingRequests() {
  const { userId } = useMe();
  return useQuery({
    queryKey: ["requests", userId],
    queryFn: () => pendingRequests(userId!),
    enabled: !!userId,
  });
}

function Wordmark() {
  return (
    <Link to="/feed" className="inline-flex items-center gap-2.5 rounded-sm">
      <span aria-hidden className="size-2.5 rounded-full bg-primary" />
      <span className="font-display text-[22px] font-bold leading-none">CineLog</span>
    </Link>
  );
}

export function AppShell() {
  const { user, profile, profileError } = useMe();
  const requests = usePendingRequests();
  const { t } = useLang();
  const pending = requests.data?.length ?? 0;
  const name = profile?.display_name ?? user?.name ?? user?.email ?? "Member";
  const avatar = profile?.avatar_url ?? user?.image ?? null;

  return (
    <div className="grain min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[220px] flex-col border-r border-border bg-background/80 px-6 pb-6 pt-[38px] lg:flex">
        <Wordmark />
        <nav aria-label="Main" className="mt-[34px] flex flex-col gap-[5px]">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex h-10 items-center justify-between rounded-md border-l-2 border-transparent px-3 text-[15px] text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{
                className:
                  "!border-primary bg-linear-to-r from-primary/25 to-primary/5 font-medium !text-foreground",
              }}
            >
              {t(item.label)}
              {item.to === "/profile" && pending > 0 ? (
                <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                  {pending}
                  <span className="sr-only"> follow requests</span>
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3 border-t border-border pt-4">
          <LangSwitch />
          <Link to="/profile" className="flex min-w-0 items-center gap-2.5 rounded-md">
            <MemberAvatar name={name} src={avatar} className="size-8 text-xs" />
            <span className="min-w-0 truncate text-sm font-medium">{name}</span>
          </Link>
          <div className="flex items-center gap-4 text-[13px] text-muted-foreground">
            <Link to="/settings" className="rounded-sm hover:text-foreground">
              Settings
            </Link>
            <SignOutControl>
              <button type="button" className="cursor-pointer rounded-sm hover:text-foreground">
                Sign out
              </button>
            </SignOutControl>
          </div>
        </div>
      </aside>

      {/* Phone and tablet top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-sm lg:hidden">
        <Wordmark />
        <div className="flex items-center gap-1">
          <LangSwitch />
          <Link
            to="/settings"
            aria-label="Settings"
            className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          >
            <Settings className="size-5" />
          </Link>
          <SignOutControl>
            <button
              type="button"
              aria-label="Sign out"
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-5" />
            </button>
          </SignOutControl>
        </div>
      </header>

      <main id="main" className="pb-24 lg:pb-0 lg:pl-[220px]">
        {profileError ? (
          <div role="alert" className="border-b border-primary/40 bg-primary/10 px-6 py-3 text-sm">
            Your profile could not be loaded, so saving is unavailable. Reload the page to try again.
          </div>
        ) : null}
        <Outlet />
      </main>

      {/* Phone and tablet bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground"
            activeProps={{ className: "!text-foreground font-medium [&_svg]:text-primary" }}
          >
            <item.icon className="size-5" aria-hidden />
            {t(item.label)}
            {item.to === "/profile" && pending > 0 ? (
              <span className="absolute right-[26%] top-2 size-2 rounded-full bg-primary">
                <span className="sr-only">{pending} follow requests</span>
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Standard page frame for screens other than the feed. */
export function Page({ title, emphasis, actions, children }: {
  title: string;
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
