import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { LibraryGrid } from "@/components/journal";
import { useMe } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/_authenticated/watchlist")({
  head: () => pageHead("Watchlist", "CineLog"),
  component: Library,
});
function Library() {
  const { userId } = useMe();
  const { t } = useLang();
  return (
    <Page title={t("Watchlist")}>
      {userId && <LibraryGrid key={userId} user={userId} watchlist />}
    </Page>
  );
}
