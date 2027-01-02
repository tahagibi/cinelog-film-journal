import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/community-guidelines")({
  ssr: true,
  head: () => pageHead("Community guidelines", "Spoilers, safety and reporting on CineLog."),
  component: () => <InfoPage page="community-guidelines" />,
});
