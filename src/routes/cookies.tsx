import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/cookies")({
  ssr: true,
  head: () => pageHead("Cookies and storage", "Browser storage, sessions and device preferences."),
  component: () => <InfoPage page="cookies" />,
});
