import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/forgot-password")({
  ssr: false,
  component: () => <AuthPage mode="forgot-password" />,
});
