import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MemberAvatar } from "@/components/member-avatar";
import { Poster } from "@/components/poster";
import { StarInput, Stars } from "@/components/stars";
import { useMe } from "@/hooks/use-me";
import { setHelpful, setLike } from "@/lib/api";
import { plural, timeAgo } from "@/lib/format";
import type { ReviewItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ReviewCard({ review, full = false }: { review: ReviewItem; full?: boolean }) {
  const { userId } = useMe();
  const qc = useQueryClient();
  const [revealed, setRevealed] = useState(false);
  const mine = userId === review.userId;
  const refresh = () => qc.invalidateQueries({ queryKey: ["reviews"] });

  const like = useMutation({
    mutationFn: (liked: boolean) => setLike(userId!, review.id, liked),
    onSettled: refresh,
    onError: (e) => toast.error(e.message),
  });
  const helpful = useMutation({
    mutationFn: (stars: number | null) => setHelpful(userId!, review.id, stars),
    onSettled: refresh,
    onError: (e) => toast.error(e.message),
  });

  const liked = like.isPending ? like.variables : review.likedByMe;
  const likeCount = review.likeCount + (liked === review.likedByMe ? 0 : liked ? 1 : -1);
  const myHelpful = helpful.isPending ? helpful.variables : review.myHelpful;
  const hidden = review.containsSpoilers && !revealed;

  return (
    <article className="flex gap-4 rounded-[14px] border border-border bg-card p-4 sm:gap-5 sm:p-5">
      <Link
        to="/film/$ref"
        params={{ ref: review.filmId }}
        className="w-14 shrink-0 self-start rounded-[10px] sm:w-[86px]"
        aria-label={`${review.filmTitle}, film page`}
      >
        <Poster src={review.filmPosterUrl} title={review.filmTitle} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <Link
            to="/u/$username"
            params={{ username: review.authorUsername }}
            className="flex min-w-0 items-center gap-2.5 rounded-sm"
          >
            <MemberAvatar name={review.authorName} src={review.authorAvatarUrl} />
            <span className="truncate text-[13.5px] font-medium">{review.authorName}</span>
          </Link>
          <time dateTime={review.createdAt} className="shrink-0 text-xs text-muted-foreground">
            {timeAgo(review.createdAt)}
          </time>
        </div>
        <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-display text-[19px] font-semibold leading-snug">
            <Link to="/film/$ref" params={{ ref: review.filmId }} className="rounded-sm hover:underline">
              {review.filmTitle}
            </Link>
          </h3>
          {review.filmYear ? <span className="text-[13px] text-muted-foreground">{review.filmYear}</span> : null}
          <Stars value={review.rating} className="text-[13px]" />
        </div>
        <div className="relative mt-2">
          <p
            className={cn(
              "whitespace-pre-line text-[14.5px] leading-[23px] text-soft",
              !full && "line-clamp-5",
              hidden && "select-none blur-[6px]",
            )}
            aria-hidden={hidden}
          >
            {review.body}
          </p>
          {hidden ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="cursor-pointer rounded-full border border-border bg-background/90 px-3.5 py-1.5 text-xs font-medium hover:bg-accent"
              >
                Contains spoilers · Reveal
              </button>
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-[12.5px] text-muted-foreground">
          <div className="flex items-center gap-5">
            <button
              type="button"
              aria-pressed={liked}
              aria-label={liked ? "Unlike this review" : "Like this review"}
              disabled={!userId}
              onClick={() => like.mutate(!liked)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm py-1.5 hover:text-foreground"
            >
              <Heart className={cn("size-3.5 text-primary", liked && "fill-primary")} aria-hidden />
              <span aria-label={plural(likeCount, "like")}>{likeCount}</span>
            </button>
            <Link to="/review/$id" params={{ id: review.id }} className="rounded-sm py-1.5 hover:text-foreground">
              {plural(review.commentCount, "comment")}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            {review.helpfulAvg !== null && review.helpfulCount > 0 ? (
              <span title={plural(review.helpfulCount, "rating")}>
                Helpful {review.helpfulAvg.toFixed(1)}
                <span className="sr-only"> out of 5 from {plural(review.helpfulCount, "rating")}</span>
                {mine ? ` · ${plural(review.helpfulCount, "rating")}` : " ·"}
              </span>
            ) : mine ? (
              <span>No helpful ratings yet</span>
            ) : null}
            {mine ? null : (
              <>
                <span>Rate this review</span>
                <StarInput
                  value={myHelpful ?? null}
                  onChange={(v) => helpful.mutate(v)}
                  label={`Rate ${review.authorName}'s review as helpful`}
                  disabled={!userId}
                  className="text-[13px]"
                />
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
