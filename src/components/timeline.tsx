import { displayDate } from "@/lib/display-date";
import { OfficialMark } from "./official";
import { Repeat2 } from "lucide-react";
import { PostCard } from "@/components/posts";
import { ReviewCard } from "./review-card";
import { More } from "./journal";
import { Link } from "@tanstack/react-router";
import { useLang } from "@/lib/i18n";
import { useTimeline } from "@/hooks/use-timeline";
import { EmptyState, ReviewSkeleton, ErrorNote } from "./states";
export function LikedTimeline({ owner }: { owner?: string } = {}) {
  const timeline = useTimeline({ likes: true, likesOwner: owner });
  return (
    <div className="space-y-4">
      <Timeline
        timeline={timeline}
        empty={
          <EmptyState
            title={timeline.tr ? "Henüz beğendiğin bir gönderi yok" : "No liked posts yet"}
          />
        }
      />
    </div>
  );
}
export function ProfileTimeline({ author, pins }: { author: string; pins: string[] }) {
  const timeline = useTimeline({ author, pins });
  return (
    <div className="space-y-4">
      <Timeline
        timeline={timeline}
        empty={<EmptyState title={timeline.tr ? "Başka gönderi yok" : "No more posts"} />}
      />
    </div>
  );
}
export function Timeline({
  timeline,
  empty,
}: {
  timeline: ReturnType<typeof useTimeline>;
  empty: React.ReactNode;
}) {
  const { waiting, sources, entries, more, tr } = timeline;
  const { lang } = useLang();
  return waiting ? (
    <ReviewSkeleton />
  ) : (
    <>
      {sources.some((q) => q.isError && !q.data) && (
        <ErrorNote
          message={tr ? "Akışın bir kısmı yüklenemedi." : "Some posts could not be loaded."}
          onRetry={() => sources.filter((q) => q.isError).forEach((q) => void q.refetch())}
        />
      )}
      {entries.map((r) => (
        <section key={r.target} className="space-y-1.5">
          {r.actor && (
            <Link
              to="/u/$username"
              params={{ username: r.actor.username }}
              className="flex items-center gap-2 px-3 text-xs text-muted-foreground hover:underline"
            >
              <Repeat2 className="size-4 text-repost" />@{r.actor.username}{" "}
              <OfficialMark id={r.actor.id} /> {tr ? "yeniden paylaştı" : "reposted"} ·{" "}
              {displayDate(r.created, lang === "tr", "time")}
            </Link>
          )}
          {r.review ? <ReviewCard review={r.review} /> : <PostCard post={r.post!} />}
        </section>
      ))}
      {more ? (
        <More
          busy={more.isFetching}
          failed={more.isFetchNextPageError}
          load={() => void more.fetchNextPage()}
        />
      ) : (
        !entries.length && !sources.some((q) => q.isError) && empty
      )}
    </>
  );
}
