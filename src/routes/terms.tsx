import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/terms")({
  ssr: true,
  head: () => pageHead("Terms of use", "Using your CineLog account and sharing content."),
  component: () => <InfoPage page="terms" />,
});
