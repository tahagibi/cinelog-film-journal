import { useResumePages } from "@/hooks/use-entry-state";
import { useExclusions } from "@/hooks/use-exclusions";
import { useSocial } from "@/hooks/use-social";
import { mergeTimeline, type Entry } from "@/lib/timeline";
import { community, type Post } from "@/lib/social";
import { readText, listReposts, likedReviews } from "@/lib/text-posts.functions";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { reviewPage } from "@/lib/api";
import { useLibrary } from "./use-library";
export function useTimeline({
  stream,
  ids = [],
  ready = true,
  likes = false,
  likesOwner,
  author,
  pins = [],
}: {
  stream?: "circle" | "explore";
  ids?: string[];
  ready?: boolean;
  likes?: boolean;
  likesOwner?: string | undefined;
  author?: string;
  pins?: string[];
}) {
  const { userId, tr, state } = useSocial();
  const blocked = useExclusions(userId);
  const explore = stream === "explore";
  const { prefs } = useLibrary();
  const visit = useServerFn(likedReviews);
  const visitor = likes && likesOwner && likesOwner !== userId ? likesOwner : null;
  const list = useInfiniteQuery({
    ...(visitor ? { gcTime: 0, refetchInterval: 20000, retry: false } : {}),
    refetchOnWindowFocus: false,
    queryKey: likes
      ? ["reviews", "likes", userId, visitor]
      : author
        ? ["reviews", "profile", userId, author]
        : ["reviews", "stream", userId, explore, explore ? "" : ids.join(",")],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      visitor
        ? visit({ data: { owner: visitor, page: pageParam } })
        : reviewPage(
            likes ? { liked: true } : author ? { author } : explore ? {} : { circle: ids },
            pageParam,
          ),
    getNextPageParam: (last, pages) => (last.more ? pages.length : undefined),
    enabled: !!userId && ready,
  });

  const load = useServerFn(readText),
    shares = useServerFn(listReposts);
  const text = useInfiniteQuery({
    queryKey: ["text-posts", userId, likes ? "likes" : "stream", stream, author, visitor],
    ...(visitor ? { gcTime: 0, refetchInterval: 20000 } : {}),
    queryFn: ({ pageParam }) =>
      load({
        data: {
          author,
          stream,
          offset: pageParam,
          ...(visitor ? { likesOwner: visitor } : {}),
          ...(likes ? { personal: "likes" as const } : {}),
        },
      }),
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
    enabled: !!userId && !likes,
    retry: 1,
  });
  const filter = likes ? { type: "likes" } : { author, stream };
  const rpc = useInfiniteQuery({
    queryKey: ["posts", userId, filter],
    queryFn: ({ pageParam }) => community<Post[]>("posts", { ...filter, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === 30 ? pages.length : undefined),
    enabled: !!state.data && !visitor,
  });
  const scope = JSON.stringify([userId, visitor, likes, author, stream]);
  useResumePages("reviews." + scope, list);
  useResumePages("posts." + scope, text);
  const sources = [
    list,
    text,
    ...(likes ? [] : [reposts]),
    ...(state.data && !visitor ? [rpc] : []),
  ];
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
      ...(likes
        ? []
        : [{ rows: reposts.data?.pages.flatMap((p) => p.items) ?? [], more: reposts.hasNextPage }]),
      ...(state.data && !visitor
        ? [{ rows: rpc.data?.pages.flat().map(asEntry) ?? [], more: rpc.hasNextPage }]
        : []),
    ],
    [...blocked, ...prefs.muted],
    author
      ? [...prefs.hiddenReviews, ...pins.map((v) => v.replace(/^post:/, ""))]
      : prefs.hiddenReviews,
  );
  const more = sources[next];
  return {
    entries: visitor && sources.some((q) => q.isError) ? [] : entries,
    tr,
    list,
    text,
    reposts,
    sources,
    waiting,
    load,
    shares,
    more,
  };
}
