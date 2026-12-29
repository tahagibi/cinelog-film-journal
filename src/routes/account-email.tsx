import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/account-email")({
  ssr: false,
  component: () => <AuthPage mode="account-email" />,
});
