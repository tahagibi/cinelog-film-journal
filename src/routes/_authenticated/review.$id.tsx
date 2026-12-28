import { Report } from "@/components/report";
import { useExclusions } from "@/hooks/use-exclusions";
import { EmojiPicker } from "@/components/emoji-picker";
import { CardText } from "@/components/card-interactions";
import { Mentions } from "@/components/mentions";
import { threadRows, replyLink, visibleThreads } from "@/lib/threads";
import { useEffect, useRef } from "react";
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
  const blocked = useExclusions(userId);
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
        ) : !review.data || blocked.includes(review.data.userId) || !userId ? (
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
  const blocked = useExclusions(me);
  const rows = threadRows(
    comments.data?.pages.flatMap((p) =>
      p.slice(0, 30).filter((c) => !blocked.includes(c.user_id)),
    ) ?? [],
  );
  const located = useRef("");
  useEffect(() => {
    const hash = location.hash;
    if (!/^#comment-[a-f0-9-]{36}$/i.test(hash) || located.current === hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      located.current = hash;
      el.scrollIntoView({ block: "center" });
    } else if (comments.hasNextPage && !comments.isFetching && !comments.isError)
      void comments.fetchNextPage();
  }, [comments]);
  const [reply, setReply] = useState<string | null>(null);
  const target = rows.find((r) => r.id === reply);
  const tr = lang === "tr";
  const [spoiler, setSpoiler] = useState(false),
    [open, setOpen] = useState<string[]>([]),
    [collapsed, setCollapsed] = useState<string[]>([]),
    [latest, setLatest] = useState(false);
  const parents = new Set(rows.map((r) => r.parent));
  const spoilerLabel = "[Spoiler]\n";
  const prefix = (target ? replyLink(target.id) : "") + (spoiler ? spoilerLabel : "");
  const max = 2000 - prefix.length;

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["comments", id] }),
      qc.invalidateQueries({ queryKey: ["reviews"] }),
    ]);
  const onError = (e: Error) => toast.error(t(e.message));
  const post = useMutation({
    mutationFn: () => addComment(me, id, prefix + body.trim()),
    onSuccess: () => {
      setBody("");
      setSpoiler(false);
      setCollapsed([]);
      setReply(null);
      return refresh();
    },
    onError,
  });
  const valid = !!body.trim() && body.length <= max && (!reply || !!target) && !post.isPending;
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
          if (valid) post.mutate();
        }}
      >
        {reply && (
          <div className="flex items-center gap-2 rounded-lg border-l-2 border-primary bg-card p-3 text-sm">
            <div className="min-w-0 flex-1">
              <strong>
                {target
                  ? (lang === "tr" ? "Yanıtlanan" : "Replying to") + " @" + target.author?.username
                  : lang === "tr"
                    ? "Yorum artık görünmüyor"
                    : "Comment unavailable"}
              </strong>
              <p className="truncate text-muted-foreground">
                {target?.body.startsWith(spoilerLabel) ? "Spoiler" : target?.body}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              disabled={post.isPending}
              onClick={() => setReply(null)}
            >
              {lang === "tr" ? "Vazgeç" : "Cancel"}
            </Button>
          </div>
        )}
        <Textarea
          ref={editor}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          aria-label={t("Write a comment")}
          placeholder={t("Write a comment")}
          rows={3}
          maxLength={max}
          value={body}
          disabled={post.isPending}
          onChange={(e) => setBody(e.target.value)}
        />
        <Mentions body={body} max={max} change={setBody} />
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <EmojiPicker
              editor={editor}
              body={body}
              max={max}
              change={setBody}
              disabled={post.isPending}
            />
            <label className="flex gap-1 items-center">
              <input
                type="checkbox"
                disabled={post.isPending}
                checked={spoiler}
                onChange={(e) => setSpoiler(e.target.checked)}
              />{" "}
              Spoiler
            </label>
            {body.length}/{max}
          </span>
          <Button disabled={!valid}>
            {reply ? (lang === "tr" ? "Yanıt gönder" : "Send reply") : t("Post comment")}
          </Button>
        </div>
      </form>
      {!!rows.length && (
        <div className="flex gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={latest}
            onClick={() => setLatest(!latest)}
          >
            {latest ? (tr ? "En eski başa" : "Oldest first") : tr ? "En yeni başa" : "Newest first"}
          </Button>
          {rows.some((r) => r.depth > 0) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setCollapsed(
                  collapsed.length ? [] : rows.filter((r) => parents.has(r.id)).map((r) => r.id),
                )
              }
            >
              {collapsed.length
                ? tr
                  ? "Tüm yanıtları aç"
                  : "Expand replies"
                : tr
                  ? "Yanıtları daralt"
                  : "Collapse replies"}
            </Button>
          )}
          {comments.hasNextPage && (
            <small>
              {tr
                ? "Sıralama yüklenen yorumlara uygulanır."
                : "Ordering applies to loaded comments."}
            </small>
          )}
        </div>
      )}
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
          {visibleThreads(rows, collapsed, latest).map((c) => (
            <li
              key={c.id}
              id={"comment-" + c.id}
              style={{ marginInlineStart: Math.min(c.depth, 3) * 16 }}
              className={
                c.depth
                  ? "py-4 border-l-2 border-primary/40 pl-3 scroll-mt-24"
                  : "py-4 scroll-mt-24"
              }
            >
              {c.parent && (
                <div className="mb-2 text-xs text-muted-foreground">
                  {c.depth ? (
                    <a className="hover:underline" href={"#comment-" + c.parent}>
                      ↩ @{rows.find((p) => p.id === c.parent)?.author?.username}
                    </a>
                  ) : lang === "tr" ? (
                    "Önceki yorum görünmüyor"
                  ) : (
                    "Original comment unavailable"
                  )}
                </div>
              )}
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
                    disabled={post.isPending}
                    onClick={() => {
                      setReply(c.id);
                      editor.current?.focus();
                    }}
                  >
                    {lang === "tr" ? "Yanıtla" : "Reply"}
                  </Button>
                )}
                {parents.has(c.id) && (
                  <button
                    className="text-xs underline"
                    aria-expanded={!collapsed.includes(c.id)}
                    onClick={() =>
                      setCollapsed(
                        collapsed.includes(c.id)
                          ? collapsed.filter((id) => id !== c.id)
                          : [...collapsed, c.id],
                      )
                    }
                  >
                    {collapsed.includes(c.id)
                      ? tr
                        ? "Yanıtları aç"
                        : "Expand replies"
                      : tr
                        ? "Gizle"
                        : "Collapse"}
                  </button>
                )}
                <button
                  className="text-xs underline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        location.origin + location.pathname + "#comment-" + c.id,
                      );
                      toast.success(tr ? "Bağlantı kopyalandı" : "Link copied");
                    } catch {
                      toast.error(tr ? "Kopyalanamadı" : "Copy failed");
                    }
                  }}
                >
                  {tr ? "Bağlantı" : "Copy link"}
                </button>
                {c.user_id !== me && <Report subject={{ kind: "comment", id: c.id }} />}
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
              {c.body.startsWith(spoilerLabel) && !open.includes(c.id) ? (
                <Button size="sm" variant="outline" onClick={() => setOpen([...open, c.id])}>
                  {tr ? "Spoiler · Göster" : "Spoiler · Reveal"}
                </Button>
              ) : (
                <CardText
                  body={
                    c.body.startsWith(spoilerLabel) ? c.body.slice(spoilerLabel.length) : c.body
                  }
                  full
                  tr={lang === "tr"}
                  className="mt-2 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]"
                />
              )}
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
