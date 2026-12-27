import { createFileRoute } from "@tanstack/react-router";

import { Page } from "@/components/app-shell";
import { EmptyState } from "@/components/states";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/review/$id")({
  head: () => pageHead("Review", "CineLog"),
  component: () => (
    <Page title="Review">
      <EmptyState title="This screen is not built yet" />
    </Page>
  ),
});
