import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Page } from "@/components/app-shell";
import { Poster } from "@/components/poster";
import { EmptyState, ErrorNote, POSTER_GRID, PosterRowSkeleton } from "@/components/states";
import { useMe } from "@/hooks/use-me";
import { listWatchlist } from "@/lib/api";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/watchlist")({
  head: () => pageHead("Watchlist", "Films you want to watch."),
  component: Watchlist,
});

function Watchlist() {
  const { userId } = useMe();
  const list = useQuery({ queryKey: ["watchlist", userId], queryFn: () => listWatchlist(userId!), enabled: !!userId });
  return (
    <Page title="Watchlist">
      {list.isError ? (
        <ErrorNote message="Your watchlist could not be loaded." onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <PosterRowSkeleton count={12} className={POSTER_GRID} />
      ) : list.data.length === 0 ? (
        <EmptyState title="Nothing on your watchlist">Films you save for later are kept here.</EmptyState>
      ) : (
        <ul className={POSTER_GRID}>
          {list.data.map((f) => (
            <li key={f.ref} className="min-w-0">
              <Link to="/film/$ref" params={{ ref: f.ref }} className="block rounded-[10px]">
                <Poster src={f.posterUrl} title={f.title} />
                <span className="mt-2.5 block truncate text-[13px] font-medium">{f.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
