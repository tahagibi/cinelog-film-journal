import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/login")({
  ssr: false,
  component: () => <AuthPage mode="login" />,
});
