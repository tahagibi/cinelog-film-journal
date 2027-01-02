import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/data-rights")({
  ssr: true,
  head: () => pageHead("Requests and rights", "Privacy requests and rights under Law No. 6698."),
  component: () => <InfoPage page="data-rights" />,
});
