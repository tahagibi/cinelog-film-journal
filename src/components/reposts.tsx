import { OfficialMark } from "./official";
import { EmptyState, ReviewSkeleton } from "./states";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  useIsMutating,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Repeat2 } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { listReposts, myReposts, setRepost } from "@/lib/text-posts.functions";
import { Button } from "./ui/button";
import { PostCard } from "./posts";
import { ReviewCard } from "./review-card";

export function RepostButton({ target }: { target: string }) {
  const { userId } = useMe();
  const tr = useLang().lang === "tr";
  const qc = useQueryClient();
  const fetchMine = useServerFn(myReposts);
  const save = useServerFn(setRepost);
  const key = ["my-reposts", userId];
  const mutationKey = ["repost", userId, target];
  const busy = useIsMutating({ mutationKey }) > 0;
  const mine = useQuery({
    queryKey: key,
    queryFn: () => fetchMine(),
    enabled: !!userId,
    staleTime: 60000,
    retry: 1,
    retryOnMount: false,
  });
  const change = useMutation({
    mutationKey,
    mutationFn: (active: boolean) => save({ data: { target, active } }),
    onSuccess: async (active) => {
      qc.setQueryData<string[]>(key, (old = []) =>
        active ? [...new Set([...old, target])] : old.filter((id) => id !== target),
      );
      toast.success(
        active
          ? tr
            ? "Yeniden paylaşıldı"
            : "Reposted"
          : tr
            ? "Yeniden paylaşım geri alındı"
            : "Repost undone",
      );
      await qc.invalidateQueries({ queryKey: ["reviews", "reposts"] });
    },
    onError: () =>
      toast.error(tr ? "Yeniden paylaşım güncellenemedi." : "Could not update repost."),
  });
  const active = change.isPending ? change.variables : !!mine.data?.includes(target);
  const label = active
    ? tr
      ? "Yeniden paylaşımı geri al"
      : "Undo repost"
    : tr
      ? "Yeniden paylaş"
      : "Repost";
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={
        "rounded-full hover:bg-repost/10 hover:text-repost [&_svg]:size-5 " +
        (active ? "text-repost bg-repost/10" : "text-muted-foreground")
      }
      disabled={busy || mine.isPending || !userId}
      onClick={async () => {
        const current = mine.data ?? (await mine.refetch()).data;
        if (!current) {
          toast.error(tr ? "Paylaşımlar yüklenemedi." : "Could not load reposts.");
          return;
        }
        change.mutate(!current.includes(target));
      }}
    >
      <Repeat2 aria-hidden strokeWidth={active ? 2.6 : 2} />
    </Button>
  );
}

export function Reposts({
  author,
  stream,
  standalone = false,
}: {
  standalone?: boolean;
  author?: string;
  stream?: "circle" | "explore";
}) {
  const { userId } = useMe();
  const { prefs } = useLibrary();
  const tr = useLang().lang === "tr";
  const fetchShares = useServerFn(listReposts);
  const q = useInfiniteQuery({
    queryKey: ["reviews", "reposts", userId, author, stream],
    queryFn: ({ pageParam }) => fetchShares({ data: { author, stream, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (p) => p.next ?? undefined,
    enabled: !!userId,
    retry: 1,
    staleTime: 15000,
  });
  const rows =
    q.data?.pages
      .flatMap((p) => p.items)
      .filter(
        (r) =>
          !prefs.muted.includes(r.actor.id) &&
          !prefs.muted.includes(r.review?.userId ?? r.post!.author.id) &&
          !prefs.hiddenReviews.includes(r.target),
      ) ?? [];
  if (!rows.length && !q.hasNextPage && !q.isError) {
    if (!standalone) return null;
    if (q.isPending) return <ReviewSkeleton />;
    return <EmptyState title={tr ? "Gösterilecek repost yok" : "No reposts to show"} />;
  }
  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <section key={r.actor.id + r.target} className="space-y-1.5">
          <Link
            to="/u/$username"
            params={{ username: r.actor.username }}
            className="flex items-center gap-2 px-3 text-xs font-medium text-muted-foreground hover:underline"
          >
            <Repeat2 className="size-4 shrink-0 text-repost" aria-hidden />
            <span className="truncate">
              @{r.actor.username} <OfficialMark id={r.actor.id} />{" "}
              {tr ? "yeniden paylaştı" : "reposted"}
            </span>
            <time className="shrink-0" dateTime={r.created}>
              {new Date(r.created).toLocaleDateString(tr ? "tr" : "en", {
                day: "numeric",
                month: "short",
              })}
            </time>
          </Link>
          {r.review ? <ReviewCard review={r.review} /> : r.post ? <PostCard post={r.post} /> : null}
        </section>
      ))}
      {q.isError ? (
        <Button variant="ghost" onClick={() => void q.refetch()}>
          {tr ? "Yeniden paylaşımları tekrar yükle" : "Retry reposts"}
        </Button>
      ) : (
        q.hasNextPage && (
          <Button variant="ghost" disabled={q.isFetching} onClick={() => void q.fetchNextPage()}>
            {tr ? "Daha fazla yeniden paylaşım" : "More reposts"}
          </Button>
        )
      )}
    </div>
  );
}
