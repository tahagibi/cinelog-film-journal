import { createFileRoute } from "@tanstack/react-router";

import { Page } from "@/components/app-shell";
import { EmptyState } from "@/components/states";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/u/$username")({
  head: () => pageHead("Member", "CineLog"),
  component: () => (
    <Page title="Member">
      <EmptyState title="This screen is not built yet" />
    </Page>
  ),
});
