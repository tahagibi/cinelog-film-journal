import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/privacy")({
  ssr: true,
  head: () =>
    pageHead("Privacy policy", "How CineLog handles your account, activity and privacy choices."),
  component: () => <InfoPage page="privacy" />,
});
