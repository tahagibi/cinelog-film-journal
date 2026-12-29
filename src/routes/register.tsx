import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth-page";
export const Route = createFileRoute("/register")({
  ssr: false,
  component: () => <AuthPage mode="register" />,
});
