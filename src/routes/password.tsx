import { FactorGate } from "@/components/security-controls";
import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/password")({
  ssr: false,
  component: () => (
    <FactorGate>
      <AuthPage mode="password" />
    </FactorGate>
  ),
});
