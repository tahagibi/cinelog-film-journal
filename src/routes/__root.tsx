import { supabase } from "@/integrations/supabase/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  redirect,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { loadSession } from "@/lib/session";
import { LangProvider } from "@/components/language";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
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
    ["/", "/login", "/register", "/forgot-password"].includes(location.pathname),
  beforeLoad: async () => {
    const recovery =
      typeof window !== "undefined" &&
      new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
    const session = await loadSession();
    if (recovery && session && location.pathname !== "/password")
      throw redirect({ to: "/password", replace: true });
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
        <div
          id="cine-loading"
          style={{
            background: "#0e0e12",
            color: "#fafafa",
            fontFamily: "Georgia,serif",
            textAlign: "center",
            paddingTop: "42vh",
            minHeight: "100vh",
          }}
        >
          <strong style={{ fontSize: 28 }}>CineLog</strong>
          <div style={{ margin: "16px auto", height: 3, width: 64, background: "#c61030" }} />
          <a href="/login?retry=1" style={{ color: "#ddd", fontSize: 14 }}>
            Giriş yap · Sign in
          </a>
        </div>
        <style>
          {"#cine-loading:has(~ :not(script,style,link,template,noscript)){display:none}"}
        </style>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// The hosted font stylesheet must not block first paint.
function RootComponent() {
  useEffect(() => {
    document.getElementById("cine-loading")?.setAttribute("hidden", "");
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
        window.location.pathname === "/" &&
        (event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")
      ) {
        window.location.replace(
          recoveryReturn || event === "PASSWORD_RECOVERY" ? "/password" : "/feed",
        );
        return;
      }
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && session?.user.id && active && session.user.id !== active)
      ) {
        queryClient.clear();
        window.location.replace("/");
      }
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
        <Outlet />
      </LangProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
