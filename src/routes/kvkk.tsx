import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/kvkk")({
  ssr: true,
  head: () =>
    pageHead("KVKK notice", "How personal information is processed on CineLog under Turkish law."),
  component: () => <InfoPage page="kvkk" />,
});
