import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Page } from "@/components/app-shell";
import { Poster } from "@/components/poster";
import { EmptyState, ErrorNote, POSTER_GRID, PosterRowSkeleton } from "@/components/states";
import { Stars } from "@/components/stars";
import { useMe } from "@/hooks/use-me";
import { listMyVault } from "@/lib/api";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/vault")({
  head: () => pageHead("My Vault", "Every film you have watched, with your ratings."),
  component: Vault,
});

function Vault() {
  const { userId } = useMe();
  const vault = useQuery({ queryKey: ["vault", userId], queryFn: () => listMyVault(userId!), enabled: !!userId });
  return (
    <Page title="My" emphasis="Vault">
      {vault.isError ? (
        <ErrorNote message="Your vault could not be loaded." onRetry={() => void vault.refetch()} />
      ) : !vault.data ? (
        <PosterRowSkeleton count={12} className={POSTER_GRID} />
      ) : vault.data.length === 0 ? (
        <EmptyState title="Your vault is empty">Films you mark as watched are kept here.</EmptyState>
      ) : (
        <ul className={POSTER_GRID}>
          {vault.data.map((e) => (
            <li key={e.film.ref} className="min-w-0">
              <Link to="/film/$ref" params={{ ref: e.film.ref }} className="block rounded-[10px]">
                <Poster src={e.film.posterUrl} title={e.film.title} />
                <span className="mt-2.5 block truncate text-[13px] font-medium">{e.film.title}</span>
                {e.rating !== null ? <Stars value={e.rating} className="mt-1 text-xs" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
