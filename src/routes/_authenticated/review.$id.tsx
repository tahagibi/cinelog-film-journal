import { useRef } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/app-shell";
import { MemberAvatar } from "@/components/member-avatar";
import { ReviewCard } from "@/components/review-card";
import { ReviewComposer } from "@/components/review-composer";
import { EmptyState, ErrorNote, ReviewSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import { addComment, deleteComment, deleteReview, getReview, listComments } from "@/lib/api";
import { pageHead } from "@/lib/head";
import { useLang } from "@/lib/i18n";
import type { ReviewItem } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/review/$id")({
  head: () => pageHead("Review", "CineLog"),
  component: ReviewPage,
});

function ReviewPage() {
  const { id } = Route.useParams();
  const { userId } = useMe();
  const { t } = useLang();
  const review = useQuery({
    queryKey: ["reviews", "detail", id, userId],
    queryFn: () => getReview(id),
    enabled: !!userId,
  });
  return (
    <Page title={t("Review")}>
      <div className="max-w-3xl space-y-5">
        {review.isError ? (
          <ErrorNote
            message={t("Could not load this review.")}
            onRetry={() => void review.refetch()}
          />
        ) : review.isPending ? (
          <ReviewSkeleton />
        ) : !review.data || !userId ? (
          <EmptyState title={t("Review unavailable")} />
        ) : (
          <Discussion key={id + userId} review={review.data} me={userId} />
        )}
      </div>
    </Page>
  );
}

function Discussion({ review, me }: { review: ReviewItem; me: string }) {
  const { id } = review;
  const { lang, t } = useLang();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const comments = useInfiniteQuery({
    queryKey: ["comments", id, me],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listComments(id, pageParam),
    getNextPageParam: (p, pages) => (p.length > 30 ? pages.length : undefined),
  });
  const rows = comments.data?.pages.flatMap((p) => p.slice(0, 30)) ?? [];

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["comments", id] }),
      qc.invalidateQueries({ queryKey: ["reviews"] }),
    ]);
  const onError = (e: Error) => toast.error(t(e.message));
  const post = useMutation({
    mutationFn: () => addComment(me, id, body.trim()),
    onSuccess: () => {
      setBody("");
      return refresh();
    },
    onError,
  });
  const remove = useMutation({ mutationFn: deleteComment, onSuccess: refresh, onError });
  const erase = useMutation({
    mutationFn: () => deleteReview(id),
    onError,
    onSuccess: async () => {
      await navigate({ to: "/film/$ref", params: { ref: review.filmId }, replace: true });
      qc.removeQueries({ queryKey: ["comments", id] });
      await Promise.all(
        ["reviews", "discovery"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
    },
  });
  return (
    <>
      <ReviewCard review={review} full />
      {review.userId === me && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={erase.isPending} onClick={() => setEditing(true)}>
            {t("Edit your review")}
          </Button>
          <Button
            variant="destructive"
            disabled={erase.isPending}
            onClick={() => {
              if (window.confirm(t("Delete this review and all its comments?"))) erase.mutate();
            }}
          >
            {t("Delete review")}
          </Button>
          <ReviewComposer
            open={editing}
            onOpenChange={setEditing}
            filmTitle={review.filmTitle}
            initial={review}
            getFilmId={async () => review.filmId}
          />
        </div>
      )}
      <h2 className="font-display text-2xl font-semibold">
        {t("Comments")} · {review.commentCount}
      </h2>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim() && !post.isPending) post.mutate();
        }}
      >
        <Textarea
          ref={editor}
          aria-label={t("Write a comment")}
          placeholder={t("Write a comment")}
          rows={3}
          maxLength={2000}
          value={body}
          disabled={post.isPending}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{body.length}/2000</span>
          <Button disabled={!body.trim() || post.isPending}>{t("Post comment")}</Button>
        </div>
      </form>
      {comments.isError ? (
        <ErrorNote
          message={t("Could not load comments.")}
          onRetry={() => void comments.refetch()}
        />
      ) : !comments.data ? (
        <p>{t("Loading")}…</p>
      ) : !rows.length ? (
        <EmptyState title={t("No comments yet")} />
      ) : (
        <ol className="divide-y divide-border">
          {rows.map((c) => (
            <li key={c.id} className="py-4">
              <div className="flex flex-wrap items-center gap-3">
                {c.author && (
                  <Link
                    to="/u/$username"
                    params={{ username: c.author.username }}
                    className="flex min-w-0 items-center gap-2 font-medium"
                  >
                    <MemberAvatar name={c.author.display_name} src={c.author.avatar_url} />
                    <span className="truncate">{c.author.display_name}</span>
                  </Link>
                )}
                <time className="text-xs text-muted-foreground" dateTime={c.created_at}>
                  {new Date(c.created_at).toLocaleDateString(lang)}
                </time>
                {c.author && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setBody((v) => ("@" + c.author!.username + " " + v).slice(0, 2000));
                      editor.current?.focus();
                    }}
                  >
                    {lang === "tr" ? "Yanıtla" : "Reply"}
                  </Button>
                )}
                {c.user_id === me && (
                  <Button
                    className="ml-auto"
                    size="sm"
                    variant="ghost"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(t("Delete this comment?"))) remove.mutate(c.id);
                    }}
                  >
                    {t("Delete")}
                  </Button>
                )}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                {c.body}
              </p>
            </li>
          ))}
          {comments.hasNextPage && (
            <li>
              <Button
                variant="outline"
                disabled={comments.isFetching}
                onClick={() => void comments.fetchNextPage()}
              >
                {t("Load more")}
              </Button>
            </li>
          )}
        </ol>
      )}
    </>
  );
}
