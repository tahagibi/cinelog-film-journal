import { FactorGate } from "@/components/security-controls";
import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/account-email")({
  ssr: false,
  component: () => (
    <FactorGate>
      <AuthPage mode="account-email" />
    </FactorGate>
  ),
});
