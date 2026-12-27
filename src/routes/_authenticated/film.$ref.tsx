import { createFileRoute } from "@tanstack/react-router";

import { Page } from "@/components/app-shell";
import { EmptyState } from "@/components/states";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/film/$ref")({
  head: () => pageHead("Film", "CineLog"),
  component: () => (
    <Page title="Film">
      <EmptyState title="This screen is not built yet" />
    </Page>
  ),
});
