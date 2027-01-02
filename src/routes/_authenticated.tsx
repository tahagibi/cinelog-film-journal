import { FactorGate } from "@/components/security-controls";
import { sharedPath } from "@/lib/account-path";
import { createFileRoute, redirect } from "@tanstack/react-router";

import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: ({ context, location }) => {
    if (!context.session) {
      const next = sharedPath(location.pathname);
      if (next) throw redirect({ href: "/login?next=" + encodeURIComponent(next), replace: true });
      throw redirect({ to: "/" });
    }
  },
  component: () => (
    <FactorGate>
      <AppShell />
    </FactorGate>
  ),
});
