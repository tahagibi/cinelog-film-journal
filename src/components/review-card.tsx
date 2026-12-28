import { ReviewComposer } from "./review-composer";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "./ui/alert-dialog";
import { Report } from "@/components/report";
import { useExclusions } from "@/hooks/use-exclusions";
import { ReviewOptions, HoverMember } from "./review-options";
import { QuickAdd } from "./picks";
import { InteractiveCard, CardText } from "./card-interactions";
import { useLibrary } from "@/hooks/use-library";
import { Repost } from "./posts";
import { Button } from "./ui/button";
import { useLang } from "@/lib/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Heart, Bookmark, MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MemberAvatar } from "@/components/member-avatar";
import { Poster } from "@/components/poster";
import { StarInput, Stars } from "@/components/stars";
import { useMe } from "@/hooks/use-me";
import { deleteReview, setHelpful, setLike } from "@/lib/api";
import { plural, timeAgo } from "@/lib/format";
import type { ReviewItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ReviewCard({ review, full = false }: { review: ReviewItem; full?: boolean }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const { userId } = useMe();
  const qc = useQueryClient();
  const [action, setAction] = useState<"edit" | "delete" | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { prefs, update } = useLibrary();
  const saved = prefs.saved.includes(review.id),
    pinned = prefs.pins.includes(review.id);
  const tr = lang === "tr";
  const mine = userId === review.userId;
  const refresh = () => qc.invalidateQueries({ queryKey: ["reviews"] });

  const like = useMutation({
    mutationFn: (liked: boolean) => setLike(userId!, review.id, liked),
    onSettled: refresh,
    onError: (e) => toast.error(t(e.message)),
  });
  const helpful = useMutation({
    mutationFn: (stars: number | null) => setHelpful(userId!, review.id, stars),
    onSettled: refresh,
    onError: (e) => toast.error(t(e.message)),
  });

  if (useExclusions(userId).includes(review.userId)) return null;
  const liked = like.isPending ? like.variables : review.likedByMe;
  const likeCount = review.likeCount + (liked === review.likedByMe ? 0 : liked ? 1 : -1);
  const myHelpful = helpful.isPending ? helpful.variables : review.myHelpful;
  const hidden = review.containsSpoilers && !revealed;

  return (
    <>
      <InteractiveCard
        open={full ? null : () => void navigate({ to: "/review/$id", params: { id: review.id } })}
        liked={liked}
        reduced={prefs.motion}
        toggle={hidden || !userId || like.isPending ? null : () => like.mutate(!liked)}
        className="flex gap-4 rounded-[14px] border border-border bg-card p-4 sm:gap-5 sm:p-5"
      >
        <div className="group relative w-14 shrink-0 self-start sm:w-[86px]">
          <QuickAdd
            film={{
              ref: review.filmId,
              title: review.filmTitle,
              year: review.filmYear,
              posterUrl: review.filmPosterUrl,
            }}
          />
          <Link
            to="/film/$ref"
            params={{ ref: review.filmId }}
            className="block rounded-[10px]"
            aria-label={review.filmTitle + (tr ? ", film sayfası" : ", film page")}
          >
            <Poster src={review.filmPosterUrl} title={review.filmTitle} />
          </Link>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <HoverMember review={review}>
              <Link
                to="/u/$username"
                params={{ username: review.authorUsername }}
                className="flex min-w-0 items-center gap-2.5 rounded-sm"
              >
                <MemberAvatar
                  name={review.authorName}
                  src={review.authorAvatarUrl}
                  className="size-9"
                />
                <span className="truncate text-[15px] font-semibold">{review.authorName}</span>
                <span className="hidden truncate text-sm text-muted-foreground sm:block">
                  @{review.authorUsername}
                </span>
              </Link>
            </HoverMember>
            <time dateTime={review.createdAt} className="shrink-0 text-xs text-muted-foreground">
              {lang === "tr"
                ? new Date(review.createdAt).toLocaleDateString("tr-TR")
                : timeAgo(review.createdAt)}
            </time>
            <ReviewOptions review={review} onManage={setAction} />
          </div>
          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-display text-[19px] font-semibold leading-snug">
              <Link
                to="/film/$ref"
                params={{ ref: review.filmId }}
                className="rounded-sm hover:underline"
              >
                {review.filmTitle}
              </Link>
            </h3>
            {review.filmYear ? (
              <span className="text-[13px] text-muted-foreground">{review.filmYear}</span>
            ) : null}
            <Stars value={review.rating} className="text-[13px]" />
          </div>
          <div className="relative mt-2">
            <CardText
              key={review.body}
              body={review.body}
              tr={tr}
              full={full}
              hidden={hidden}
              className="[overflow-wrap:anywhere] whitespace-pre-line text-base leading-6 text-soft"
            />
            {hidden ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="cursor-pointer rounded-full border border-border bg-background/90 px-3.5 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  {t("Contains spoilers · Reveal")}
                </button>
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-[12.5px] text-muted-foreground">
            <div className="flex items-center gap-5">
              <button
                type="button"
                aria-pressed={liked}
                aria-label={liked ? t("Unlike this review") : t("Like this review")}
                disabled={!userId || like.isPending}
                onClick={() => like.mutate(!liked)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm py-1.5 hover:text-foreground"
              >
                <Heart
                  className={cn(
                    "size-[18px] text-primary transition-transform active:scale-125",
                    liked && "fill-primary",
                  )}
                  aria-hidden
                />
                <span
                  aria-label={lang === "tr" ? likeCount + " beğeni" : plural(likeCount, "like")}
                >
                  {likeCount}
                </span>
              </button>
              <Link
                to="/review/$id"
                params={{ id: review.id }}
                className="inline-flex items-center gap-1.5 rounded-sm py-1.5 hover:text-foreground"
              >
                <MessageCircle size={17} />
                {lang === "tr"
                  ? review.commentCount + " yorum"
                  : plural(review.commentCount, "comment")}
              </Link>
            </div>
            {full && (
              <div className="flex flex-wrap items-center gap-2">
                {review.helpfulAvg !== null && review.helpfulCount > 0 ? (
                  <span
                    title={
                      lang === "tr"
                        ? review.helpfulCount + " oy"
                        : plural(review.helpfulCount, "rating")
                    }
                  >
                    {t("Helpful")} {review.helpfulAvg.toFixed(1)}
                    <span className="sr-only">
                      {" "}
                      {lang === "tr" ? "/ 5 · " : "out of 5 from "}
                      {lang === "tr"
                        ? review.helpfulCount + " oy"
                        : plural(review.helpfulCount, "rating")}
                    </span>
                    {mine
                      ? ` · ${lang === "tr" ? review.helpfulCount + " oy" : plural(review.helpfulCount, "rating")}`
                      : " ·"}
                  </span>
                ) : mine ? (
                  <span>{t("No helpful ratings yet")}</span>
                ) : null}
                {mine ? null : (
                  <>
                    <span>{t("Rate this review")}</span>
                    <StarInput
                      value={myHelpful ?? null}
                      onChange={(v) => helpful.mutate(v)}
                      label={
                        lang === "tr"
                          ? t("Rate this review")
                          : `Rate ${review.authorName}'s review as helpful`
                      }
                      disabled={!userId || helpful.isPending}
                      className="text-[13px]"
                    />
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t pt-2">
            {!mine && <Report subject={{ kind: "review", id: review.id }} />}
            <Repost target={{ review: review.id }} />
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={saved}
              onClick={() =>
                update({
                  saved: saved
                    ? prefs.saved.filter((v) => v !== review.id)
                    : [review.id, ...prefs.saved],
                })
              }
            >
              <Bookmark className={saved ? "fill-current" : ""} />
              {saved ? (tr ? "Kaydedildi" : "Saved") : tr ? "Kaydet" : "Save"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={tr ? "Bağlantıyı kopyala" : "Copy link"}
              title={tr ? "Bağlantıyı kopyala" : "Copy link"}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    new URL("/review/" + review.id, location.origin).href,
                  );
                  toast.success(tr ? "Bağlantı kopyalandı" : "Link copied");
                } catch {
                  toast.error(tr ? "Bağlantı kopyalanamadı" : "Could not copy link");
                }
              }}
            >
              <Share2 />
            </Button>
            {mine && (
              <Button
                variant="ghost"
                size="sm"
                disabled={!pinned && prefs.pins.length >= 3}
                onClick={() =>
                  update({
                    pins: pinned
                      ? prefs.pins.filter((v) => v !== review.id)
                      : [review.id, ...prefs.pins],
                  })
                }
              >
                {pinned ? (tr ? "Sabitlemeyi kaldır" : "Unpin") : tr ? "Sabitle" : "Pin"}
              </Button>
            )}
          </div>
        </div>
      </InteractiveCard>
      {mine && full && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setAction("edit")}>
            {t("Edit your review")}
          </Button>
          <Button variant="destructive" onClick={() => setAction("delete")}>
            {t("Delete review")}
          </Button>
        </div>
      )}
      {mine && action === "edit" && (
        <ReviewComposer
          open
          onOpenChange={(open) => {
            if (!open) setAction(null);
          }}
          filmTitle={review.filmTitle}
          initial={review}
          getFilmId={async () => review.filmId}
        />
      )}
      {mine && action === "delete" && (
        <DeleteReviewDialog review={review} full={full} close={() => setAction(null)} />
      )}
    </>
  );
}

function DeleteReviewDialog({
  review,
  full,
  close,
}: {
  review: ReviewItem;
  full: boolean;
  close: () => void;
}) {
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { update } = useLibrary();
  const { userId } = useMe();
  const erase = useMutation({
    mutationFn: () => deleteReview(review.id, userId!),
    onError: (e) => toast.error(t(e.message)),
    onSuccess: async () => {
      update((current) => ({
        pins: current.pins.filter((id) => id !== review.id),
        saved: current.saved.filter((id) => id !== review.id),
      }));
      toast.success(tr ? "İnceleme silindi" : "Review deleted");
      close();
      if (full) await navigate({ to: "/film/$ref", params: { ref: review.filmId }, replace: true });
      qc.removeQueries({ queryKey: ["comments", review.id] });
      await Promise.all(
        ["reviews", "discovery", "counts", "text-posts", "posts"].map((k) =>
          qc.invalidateQueries({ queryKey: [k] }),
        ),
      );
    },
  });
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !erase.isPending) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">
            {t("Delete review")} · {review.filmTitle}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("Delete this review and all its comments?")}{" "}
            {tr
              ? "Film ve puanın arşivinde kalacak. Bu işlem geri alınamaz."
              : "Your film and rating will stay in your vault. This cannot be undone."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={erase.isPending}>{t("Cancel")}</AlertDialogCancel>
          <Button variant="destructive" disabled={erase.isPending} onClick={() => erase.mutate()}>
            {erase.isPending ? (tr ? "Siliniyor…" : "Deleting…") : t("Delete review")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
