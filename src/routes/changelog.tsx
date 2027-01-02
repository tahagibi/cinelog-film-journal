import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/changelog")({
  ssr: true,
  head: () => pageHead("Release notes", "Recent updates to CineLog."),
  component: () => <InfoPage page="changelog" />,
});
