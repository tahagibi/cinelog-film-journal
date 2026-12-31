import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { displayDate } from "@/lib/display-date";
import { ManageItem, OfficialMark } from "@/components/official";
import { SpoilerToggle } from "@/components/spoiler-toggle";
import { Report } from "@/components/report";
import { useExclusions } from "@/hooks/use-exclusions";
import { EmojiPicker } from "@/components/emoji-picker";
import { CardText } from "@/components/card-interactions";
import { Mentions } from "@/components/mentions";
import { threadRows, replyLink, visibleThreads } from "@/lib/threads";
import { useEffect, useRef } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/app-shell";
import { MemberAvatar } from "@/components/member-avatar";
import { ReviewCard } from "@/components/review-card";
import { EmptyState, ErrorNote } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import { Heart, Pencil } from "lucide-react";
import {
  editReviewComment,
  likeReviewComment,
  addComment,
  deleteComment,
  getReview,
  listComments,
} from "@/lib/api";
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
          <CineLoading inline />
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
  const [body, setBody] = useState("");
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
  const [located, markLocated] = useEntryState("located." + id, "");
  useEffect(() => {
    const hash = location.hash;
    if (!/^#comment-[a-f0-9-]{36}$/i.test(hash) || located === hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      markLocated(hash);
      el.scrollIntoView({ block: "center" });
    } else if (comments.hasNextPage && !comments.isFetching && !comments.isError)
      void comments.fetchNextPage();
  }, [comments, located, markLocated]);
  const [reply, setReply] = useState<string | null>(null);
  const target = rows.find((r) => r.id === reply);
  const tr = lang === "tr";
  const [spoiler, setSpoiler] = useState(false),
    [open, setOpen] = useState<string[]>([]),
    [collapsed, setCollapsed] = useEntryState<string[]>("review.collapsed." + id, []),
    [latest, setLatest] = useEntryState("review.latest." + id, false);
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
  const [editing, setEditing] = useState<{ id: string; text: string; prefix: string } | null>(null);
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => editReviewComment(id, body),
    onSuccess: async () => {
      await refresh();
      setEditing(null);
    },
    onError: () => toast.error(tr ? "Yorum güncellenemedi" : "Could not update comment"),
  });
  const reaction = useMutation({
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) => likeReviewComment(id, liked),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comments", id] }),
    onError: () => {
      void refresh();
      toast.error(tr ? "Beğeni kaydedilemedi" : "Could not save like");
    },
  });
  const remove = useMutation({ mutationFn: deleteComment, onSuccess: refresh, onError });
  return (
    <>
      <ReviewCard review={review} full />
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <EmojiPicker
              editor={editor}
              body={body}
              max={max}
              change={setBody}
              disabled={post.isPending}
            />
            <SpoilerToggle checked={spoiler} disabled={post.isPending} onChange={setSpoiler} />
            {body.length}/{max}
          </span>
          <Button className="ml-auto" disabled={!valid}>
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
        <CineLoading compact />
      ) : !rows.length ? (
        <EmptyState title={t("No comments yet")} />
      ) : (
        <ol className="space-y-3">
          {visibleThreads(rows, collapsed, latest).map((c) => (
            <li
              key={c.id}
              id={"comment-" + c.id}
              style={{ marginInlineStart: Math.min(c.depth, 3) * 16 }}
              className={
                c.depth
                  ? "rounded-2xl border-l-2 border-primary/40 bg-muted p-3 scroll-mt-24"
                  : "rounded-2xl border border-border bg-muted p-3 scroll-mt-24"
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
                    <span className="truncate">
                      {c.author.display_name} <OfficialMark id={c.user_id} />
                    </span>
                  </Link>
                )}
                <time className="text-xs text-muted-foreground" dateTime={c.created_at}>
                  {displayDate(c.created_at, tr, "time")}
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
                <ManageItem
                  inline
                  author={c.user_id}
                  body={c.body}
                  target={{ kind: "comment", ref: c.id }}
                />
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
              {editing?.id === c.id ? (
                <div className="mt-3 grid gap-2">
                  <Textarea
                    autoFocus
                    aria-label={tr ? "Yorumu düzenle" : "Edit comment"}
                    value={editing.text}
                    maxLength={2000 - editing.prefix.length}
                    onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                    disabled={update.isPending}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={update.isPending}
                      onClick={() => setEditing(null)}
                    >
                      {tr ? "Vazgeç" : "Cancel"}
                    </Button>
                    <Button
                      size="sm"
                      disabled={update.isPending || !editing.text.trim()}
                      onClick={() =>
                        update.mutate({ id: c.id, body: editing.prefix + editing.text.trim() })
                      }
                    >
                      {tr ? "Kaydet" : "Save"}
                    </Button>
                  </div>
                </div>
              ) : c.body.startsWith(spoilerLabel) && !open.includes(c.id) ? (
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
              <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                {c.likes != null && (
                  <button
                    type="button"
                    className="flex min-h-9 items-center gap-1.5 aria-pressed:text-primary hover:text-primary"
                    aria-pressed={c.liked}
                    disabled={reaction.isPending}
                    aria-label={
                      (c.liked ? (tr ? "Beğeniyi kaldır" : "Unlike") : tr ? "Beğen" : "Like") +
                      " · " +
                      c.likes
                    }
                    onClick={() => reaction.mutate({ id: c.id, liked: !c.liked })}
                  >
                    <Heart size={16} fill={c.liked ? "currentColor" : "none"} />
                    {c.likes}
                  </button>
                )}
                {c.user_id === me && !editing && (
                  <button
                    type="button"
                    className="flex min-h-9 items-center gap-1.5 hover:text-foreground"
                    onClick={() => {
                      const tag = c.body.startsWith(spoilerLabel) ? spoilerLabel : "";
                      setEditing({
                        id: c.id,
                        text: c.body.slice(tag.length),
                        prefix: (c.parent ? replyLink(c.parent) : "") + tag,
                      });
                    }}
                  >
                    <Pencil size={14} />
                    {tr ? "Düzenle" : "Edit"}
                  </button>
                )}
              </div>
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
