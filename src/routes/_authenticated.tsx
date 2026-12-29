import { createFileRoute, redirect } from "@tanstack/react-router";

import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
  },
  component: AppShell,
});
