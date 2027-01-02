import { clearViews } from "@/lib/view-memory";
import { guardTouchPans } from "@/lib/touch-pan";
import { afterLogin } from "@/lib/account-path";
import { useLang, pageTitle } from "@/lib/i18n";
import { CineLoading } from "@/components/cine-loading";
import { supabase } from "@/integrations/supabase/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  redirect,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { loadSession } from "@/lib/session";
import { LangProvider } from "@/components/language";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  const tr = useLang().lang === "tr";
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          {tr ? "Sayfa bulunamadı" : "Page not found"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr
            ? "Aradığın sayfa kaldırılmış veya taşınmış olabilir."
            : "The page you're looking for doesn't exist or has been moved."}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr ? "Ana sayfaya dön" : "Go home"}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  return (
    <LangProvider>
      <LocalizedError error={error} reset={reset} />
    </LangProvider>
  );
}
function LocalizedError({ error, reset }: ErrorComponentProps) {
  const tr = useLang().lang === "tr";
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {tr ? "Sayfa yüklenemedi" : "This page didn't load"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr
            ? "Bir sorun oluştu. Tekrar deneyebilir veya ana sayfaya dönebilirsin."
            : "Something went wrong on our end. You can try refreshing or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr ? "Tekrar dene" : "Try again"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {tr ? "Ana sayfaya dön" : "Go home"}
          </a>
        </div>
      </div>
    </div>
  );
}

// Supabase removes the recovery fragment when it initializes.
const recoveryReturn =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  headers: () => ({ "Cache-Control": "private, no-store" }),
  ssr: ({ location }) =>
    [
      "/",
      "/login",
      "/register",
      "/forgot-password",
      "/privacy",
      "/kvkk",
      "/data-rights",
      "/cookies",
      "/terms",
      "/community-guidelines",
      "/changelog",
    ].includes(location.pathname),
  beforeLoad: async ({ location: route }) => {
    const recovery =
      typeof window !== "undefined" &&
      new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
    const session = await loadSession();
    if (recovery && session && location.pathname !== "/password")
      throw redirect({ to: "/password", replace: true });
    if (session && ["/login", "/register"].includes(route.pathname))
      throw redirect({ href: afterLogin(route.searchStr), replace: true });
    return { session };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CineLog" },
      {
        name: "description",
        content:
          "Your personal film vault: log what you watch, share reviews with your circle and find what to watch next.",
      },
      { property: "og:title", content: "CineLog" },
      {
        property: "og:description",
        content:
          "Your personal film vault: log what you watch, share reviews with your circle and find what to watch next.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#0E0E12" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <noscript>
          <style>{".cine-screen {display:none}"}</style>JavaScript is required · JavaScript gerekli
        </noscript>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// The hosted font stylesheet must not block first paint.
function LocalizedTitle() {
  const { lang } = useLang();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.searchStr });
  useEffect(() => {
    document.title = pageTitle(lang, path, new URLSearchParams(search).get("tab") ?? undefined);
  }, [path, search, lang]);
  return null;
}
function RootComponent() {
  useEffect(guardTouchPans, []);
  const landing = useRouterState({
    select: (s) => ["/", "/login", "/register"].includes(s.location.pathname),
  });
  // The public HTML cannot know whether the browser has a session.
  const [checking, setChecking] = useState(landing);
  const waiting = checking && landing;

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    let alive = true;

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (
        session &&
        ["/", "/login", "/register"].includes(window.location.pathname) &&
        (event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")
      ) {
        window.location.replace(
          recoveryReturn || event === "PASSWORD_RECOVERY"
            ? "/password?recovery=1"
            : afterLogin(window.location.search),
        );
        return;
      }
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && session?.user.id && active && session.user.id !== active)
      ) {
        clearViews();
        queryClient.clear();
        window.location.replace("/");
      }
      if (event === "INITIAL_SESSION" || !session) setChecking(false);
      active = session?.user.id;
    });
    let active: string | undefined;
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <LangProvider>
        <LocalizedTitle />
        {waiting ? (
          <>
            <CineLoading />
            <div hidden>
              <Outlet />
            </div>
          </>
        ) : (
          <Outlet />
        )}
      </LangProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
