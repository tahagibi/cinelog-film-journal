import { useExclusions } from "@/hooks/use-exclusions";
import { useSocial } from "@/hooks/use-social";
import { mergeTimeline, type Entry } from "@/lib/timeline";
import { community, type Post } from "@/lib/social";
import { readText, listReposts } from "@/lib/text-posts.functions";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { reviewPage } from "@/lib/api";
import { useLibrary } from "./use-library";
export function useTimeline({
  stream,
  ids = [],
  ready = true,
  author,
  pins = [],
}: {
  stream?: "circle" | "explore";
  ids?: string[];
  ready?: boolean;
  author?: string;
  pins?: string[];
}) {
  const { userId, tr, state } = useSocial();
  const blocked = useExclusions(userId);
  const explore = stream === "explore";
  const { prefs } = useLibrary();
  const list = useInfiniteQuery({
    refetchOnWindowFocus: false,
    queryKey: author
      ? ["reviews", "profile", userId, author]
      : ["reviews", "stream", userId, explore, explore ? "" : ids.join(",")],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      reviewPage(author ? { author } : explore ? {} : { circle: ids }, pageParam),
    getNextPageParam: (last, pages) => (last.more ? pages.length : undefined),
    enabled: !!userId && ready,
  });

  const load = useServerFn(readText),
    shares = useServerFn(listReposts);
  const text = useInfiniteQuery({
    queryKey: ["text-posts", userId, "stream", stream, author],
    queryFn: ({ pageParam }) => load({ data: { author, stream, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (p) => p.next ?? undefined,
    enabled: !!userId,
    retry: 1,
  });
  const reposts = useInfiniteQuery({
    queryKey: ["reviews", "reposts", userId, author, stream],
    queryFn: ({ pageParam }) => shares({ data: { author, stream, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (p) => p.next ?? undefined,
    enabled: !!userId,
    retry: 1,
  });
  const rpc = useInfiniteQuery({
    queryKey: ["posts", userId, { author, stream }],
    queryFn: ({ pageParam }) => community<Post[]>("posts", { author, stream, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === 30 ? pages.length : undefined),
    enabled: !!state.data,
  });
  const sources = [list, text, reposts, ...(state.data ? [rpc] : [])];
  const waiting = state.isPending || sources.some((q) => q.isPending);
  const asEntry = (post: Post): Entry => ({
    target: post.id,
    post,
    review: null,
    created: post.created,
  });
  const { rows: entries, next } = mergeTimeline(
    [
      {
        rows:
          list.data?.pages.flatMap((p) =>
            p.items.map((review) => ({
              target: review.id,
              review,
              post: null,
              created: review.createdAt,
            })),
          ) ?? [],
        more: list.hasNextPage,
      },
      { rows: text.data?.pages.flatMap((p) => p.items.map(asEntry)) ?? [], more: text.hasNextPage },
      { rows: reposts.data?.pages.flatMap((p) => p.items) ?? [], more: reposts.hasNextPage },
      ...(state.data
        ? [{ rows: rpc.data?.pages.flat().map(asEntry) ?? [], more: rpc.hasNextPage }]
        : []),
    ],
    [...blocked, ...prefs.muted],
    author
      ? [...prefs.hiddenReviews, ...pins.map((v) => v.replace(/^post:/, ""))]
      : prefs.hiddenReviews,
  );
  const more = sources[next];
  return { entries, tr, list, text, reposts, sources, waiting, load, shares, more };
}
