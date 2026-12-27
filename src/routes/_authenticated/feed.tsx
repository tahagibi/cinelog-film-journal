import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { Poster } from "@/components/poster";
import { ReviewCard } from "@/components/review-card";
import { EmptyState, ErrorNote, PosterRowSkeleton, ReviewSkeleton } from "@/components/states";
import { Stars } from "@/components/stars";
import { useFollowLinks, useMe } from "@/hooks/use-me";
import { circleFeed, communityFeed, filmStats, listMyVault, trendingReviews } from "@/lib/api";
import { getRecommendations } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/feed")({
  validateSearch: (s: Record<string, unknown>): { tab?: string } => {
    const tab = s["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () => pageHead("Feed", "Reviews from the people you follow and films picked for you."),
  component: Feed,
});

const ROW = "grid grid-cols-3 gap-x-[15px] gap-y-5 sm:grid-cols-6";

function Feed() {
  const explore = Route.useSearch().tab === "explore";
  const { userId } = useMe();
  const links = useFollowLinks();
  const recsFn = useServerFn(getRecommendations);
  const recs = useQuery({ queryKey: ["recs", 6], queryFn: () => recsFn({ data: { limit: 6 } }), enabled: !!userId });
  const ids = [...(links.data ?? []).filter((l) => l.status === "accepted").map((l) => l.following_id), userId ?? ""];
  const circle = useQuery({
    queryKey: ["reviews", "circle", ids.join(",")],
    queryFn: () => circleFeed(ids, 30),
    enabled: !!userId && links.isSuccess && !explore,
  });
  const trending = useQuery({ queryKey: ["reviews", "trending"], queryFn: () => trendingReviews(5), enabled: !!userId && explore });
  const community = useQuery({ queryKey: ["reviews", "community"], queryFn: () => communityFeed(30), enabled: !!userId && explore });
  const year = new Date().getFullYear();
  const stats = useQuery({ queryKey: ["stats", year], queryFn: () => filmStats(year), enabled: !!userId });
  const vault = useQuery({ queryKey: ["vault", userId], queryFn: () => listMyVault(userId!), enabled: !!userId });
  const list = explore ? community : circle;
  const tab = (active: boolean) =>
    cn("rounded-sm border-b-2 pb-1 font-display text-xl font-semibold", active ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground");

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="px-4 pb-10 pt-6 sm:px-10 lg:pt-[38px]">
        <h1 className="font-display text-[28px] font-semibold leading-tight">
          For you <em className="italic">tonight</em>
        </h1>
        <div className="mt-5">
          {recs.isError ? (
            <ErrorNote message="Your picks could not be loaded." onRetry={() => void recs.refetch()} />
          ) : !recs.data ? (
            <PosterRowSkeleton count={6} className={ROW} />
          ) : recs.data.items.length === 0 ? (
            <EmptyState title="No picks yet">Rate a few films four stars or higher and your picks appear here.</EmptyState>
          ) : (
            <ul className={ROW}>
              {recs.data.items.map((f, i) => (
                <li key={f.ref} className="min-w-0">
                  <Link to="/film/$ref" params={{ ref: f.ref }} className="block rounded-[10px]">
                    <div className="relative">
                      <Poster src={f.posterUrl} title={f.title} priority />
                      {f.match !== null ? (
                        <span className={cn("absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold", i === 0 ? "bg-primary text-primary-foreground" : "bg-background/80")}>
                          {f.match}%<span className="sr-only"> match</span>
                        </span>
                      ) : null}
                    </div>
                    <span className="mt-2.5 block truncate text-[13px] font-medium">{f.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label="Feed" className="mt-10 flex gap-6">
          <Link to="/feed" className={tab(!explore)} aria-current={explore ? undefined : "page"}>
            From your circle
          </Link>
          <Link to="/feed" search={{ tab: "explore" }} className={tab(explore)} aria-current={explore ? "page" : undefined}>
            Explore
          </Link>
        </nav>
        <div className="mt-4 space-y-4">
          {explore && trending.data && trending.data.length > 0 ? (
            <>
              <h2 className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Trending</h2>
              {trending.data.map((r) => (
                <ReviewCard key={`t-${r.id}`} review={r} />
              ))}
              <h2 className="pt-3 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Latest from everyone</h2>
            </>
          ) : null}
          {list.isError ? (
            <ErrorNote message="Reviews could not be loaded." onRetry={() => void list.refetch()} />
          ) : !list.data ? (
            <>
              <ReviewSkeleton />
              <ReviewSkeleton />
            </>
          ) : list.data.length === 0 ? (
            <EmptyState
              title={explore ? "No reviews yet" : "Your circle is quiet"}
              action={
                explore ? undefined : (
                  <Link to="/feed" search={{ tab: "explore" }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                    Open Explore
                  </Link>
                )
              }
            >
              {explore ? "Be the first to post one." : "Follow people to see their reviews here. Explore shows what everyone is posting."}
            </EmptyState>
          ) : (
            list.data.map((r) => <ReviewCard key={r.id} review={r} />)
          )}
        </div>
      </div>

      <aside className="border-border px-4 pb-10 sm:px-10 xl:min-h-screen xl:border-l xl:px-7 xl:pt-[34px]" aria-label="Your year in film">
        <h2 className="font-display text-lg font-semibold">Your year in film</h2>
        <div className="mt-4 rounded-[14px] bg-primary p-5 text-primary-foreground">
          <div className="font-display text-[44px] font-bold leading-none">{stats.data?.watched ?? "–"}</div>
          <div className="mt-2 text-[13px]">films watched</div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-[14px] border border-border bg-card p-4">
            <div className="font-display text-[22px] font-semibold text-gold">{stats.data?.avg_rating != null ? Number(stats.data.avg_rating).toFixed(1) : "–"}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">avg rating</div>
          </div>
          <div className="min-w-0 rounded-[14px] border border-border bg-card p-4">
            <div className="truncate font-display text-[19px] font-semibold">{stats.data?.genres[0]?.genre ?? "–"}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">top genre</div>
          </div>
        </div>
        <h3 className="mt-9 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Recently watched</h3>
        {vault.data && vault.data.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nothing logged yet.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {(vault.data ?? []).slice(0, 4).map((e) => (
              <li key={e.film.ref}>
                <Link to="/film/$ref" params={{ ref: e.film.ref }} className="flex items-center gap-3 rounded-sm">
                  <Poster src={e.film.posterUrl} title={e.film.title} glow={false} className="w-9 shrink-0 rounded-[4px]" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium">{e.film.title}</span>
                    {e.rating !== null ? <Stars value={e.rating} className="mt-1 text-xs" /> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
