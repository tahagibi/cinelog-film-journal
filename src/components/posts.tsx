import { RepostButton } from "./reposts";
import { readText, writeText, type TextAction } from "@/lib/text-posts.functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mentions } from "@/components/mentions";
import { InteractiveCard, CardText } from "./card-interactions";
import { useMe } from "@/hooks/use-me";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, Heart, Repeat2, MessageCircle } from "lucide-react";
import { useSocial } from "@/hooks/use-social";
import { useLibrary } from "@/hooks/use-library";
import { useSearchTerm } from "@/hooks/use-search-term";
import { searchFilms, ensureFilm } from "@/lib/films.functions";
import { community, type Post } from "@/lib/social";
import type { FilmLite } from "@/lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { MemberAvatar } from "./member-avatar";
import { ReviewComposer } from "./review-composer";
import { Poster } from "./poster";
import { More } from "./journal";
import { useQuery } from "@tanstack/react-query";
import { useLang } from "@/lib/i18n";

export function Photo({ onChange }: { onChange: (s: string) => void }) {
  const tr = useLang().lang === "tr";
  return (
    <label className="relative flex cursor-pointer items-center gap-1 rounded-md p-2 hover:bg-muted focus-within:ring">
      <ImagePlus size={18} />
      <input
        className="absolute inset-0 w-full cursor-pointer opacity-0"
        aria-label={tr ? "Fotoğraf seç" : "Choose photo"}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = "";
          try {
            if (
              file.size > 8000000 ||
              !["image/jpeg", "image/png", "image/webp"].includes(file.type)
            )
              throw Error();
            const image = await createImageBitmap(file);
            const ratio = Math.min(1, 1280 / Math.max(image.width, image.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(image.width * ratio));
            canvas.height = Math.max(1, Math.round(image.height * ratio));
            const ctx = canvas.getContext("2d");
            if (!ctx) throw Error();
            ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
            image.close();
            const src = canvas.toDataURL("image/jpeg", 0.78);
            if (src.length > 1400000) throw Error();
            onChange(src);
          } catch {
            toast.error(
              tr ? "Daha küçük bir JPG, PNG veya WebP seç." : "Choose a smaller JPEG, PNG or WebP.",
            );
          }
        }}
      />
    </label>
  );
}
export function FilmPicker({ pick }: { pick: (f: FilmLite) => void }) {
  const [open, setOpen] = useState(false),
    [value, setValue] = useState("");
  const { t, lang } = useLang();
  const q = useSearchTerm(value);
  const fn = useServerFn(searchFilms);
  const films = useQuery({
    queryKey: ["picker", q, lang],
    queryFn: () =>
      fn({
        data: { q, category: "Trending", language: lang === "tr" ? "tr-TR" : "en-US", page: 1 },
      }),
    enabled: open,
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          + Film
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-auto" aria-describedby={undefined}>
        <DialogTitle>{t("Search films")}</DialogTitle>
        <Input
          aria-label={t("Search films")}
          type="search"
          value={value}
          maxLength={100}
          onChange={(e) => setValue(e.target.value)}
        />
        {films.isError
          ? t("Search failed.")
          : !films.data
            ? t("Loading")
            : !films.data.results.length
              ? t("No films found")
              : films.data.results.map((f) => (
                  <button
                    type="button"
                    key={f.ref}
                    className="flex cursor-pointer items-center gap-3 text-left hover:bg-muted"
                    onClick={() => {
                      pick(f);
                      setOpen(false);
                    }}
                  >
                    <Poster title={f.title} src={f.posterUrl} className="w-10 shrink-0" />
                    {f.title} · {f.year}
                  </button>
                ))}
      </DialogContent>
    </Dialog>
  );
}
function useTextWriter(tr: boolean) {
  const qc = useQueryClient();
  const write = useServerFn(writeText);
  return useMutation({
    mutationFn: (data: TextAction) => write({ data }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["text-posts"] }),
        qc.invalidateQueries({ queryKey: ["reviews", "reposts"] }),
      ]),
    onError: () =>
      toast.error(
        tr ? "İşlem tamamlanamadı. Lütfen tekrar dene." : "Could not save. Please try again.",
      ),
  });
}
export function Compose({
  target,
  done,
}: {
  target?: { review?: string; original?: string };
  done?: () => void;
}) {
  const { userId } = useMe();
  const draftKey = userId
    ? "cinelog-compose:" +
      userId +
      ":" +
      (target?.review
        ? "review:" + target.review
        : target?.original
          ? "post:" + target.original
          : "home")
    : "";
  return <DraftComposer key={draftKey} draftKey={draftKey} target={target} done={done} />;
}
function DraftComposer({
  draftKey,
  target,
  done,
}: {
  draftKey: string;
  target: { review?: string; original?: string } | undefined;
  done: (() => void) | undefined;
}) {
  const { profile } = useMe();
  const { state, send, busy: sending, reason, tr } = useSocial();
  const writer = useTextWriter(tr);
  const plain = !target && state.error?.message === "unavailable";
  const busy = sending || writer.isPending;
  const [photo, setPhoto] = useState("");
  const [draft, setDraft] = useState(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (typeof value?.body === "string")
        return { body: String(value.body).slice(0, 500), spoiler: value.spoiler === true };
    } catch {
      /* Storage may be disabled. */
    }
    return { body: "", spoiler: false };
  });
  const { body, spoiler } = draft;
  const [stored, setStored] = useState(!!body);
  function edit(next: typeof draft) {
    setDraft(next);
    if (!draftKey) return;
    try {
      if (next.body) sessionStorage.setItem(draftKey, JSON.stringify(next));
      else sessionStorage.removeItem(draftKey);
      setStored(!!next.body);
    } catch {
      setStored(false);
    }
  }
  const [film, setFilm] = useState<FilmLite | null>(null);
  const ensure = useServerFn(ensureFilm);
  function reset() {
    edit({ body: "", spoiler: false });
    setPhoto("");
    done?.();
  }
  return (
    <section
      id={target ? undefined : "compose"}
      className="scroll-mt-20 space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex items-start gap-3">
        {profile && (
          <MemberAvatar name={profile.display_name} src={profile.avatar_url} className="size-10" />
        )}
        <Textarea
          rows={body ? 4 : 2}
          disabled={busy}
          className="min-h-12 resize-y border-none bg-transparent md:text-base shadow-none focus:min-h-28 transition-[min-height]"
          maxLength={500}
          value={body}
          onChange={(e) => edit({ ...draft, body: e.target.value })}
          placeholder={
            tr ? "Sinema hakkında ne düşünüyorsun?" : "What’s on your mind about movies?"
          }
        />
      </div>
      <Mentions body={body} max={500} change={(v) => edit({ ...draft, body: v })} />
      {body && (
        <div className="flex gap-2 items-center justify-between text-xs text-muted-foreground">
          <span role="status">
            {stored
              ? tr
                ? "Metin bu sekmede saklandı"
                : "Text saved in this tab"
              : tr
                ? "Taslak kaydedilemedi"
                : "Draft not saved"}
          </span>
          <button
            disabled={busy}
            className="hover:underline"
            onClick={() => {
              if (confirm(tr ? "Metin taslağı silinsin mi?" : "Discard text draft?"))
                edit({ body: "", spoiler: false });
            }}
          >
            {tr ? "Taslağı sil" : "Discard draft"}
          </button>
        </div>
      )}
      {photo && (
        <button className="block" onClick={() => setPhoto("")}>
          <img className="max-h-52 rounded-lg" src={photo} alt="" />
          {tr ? "Kaldır" : "Remove"} ×
        </button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!target && !photo && <FilmPicker pick={setFilm} />}
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={tr ? "Emoji ekle" : "Insert emoji"}
            >
              ☺
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xs" aria-describedby={undefined}>
            <DialogTitle>Emoji</DialogTitle>
            <div className="grid grid-cols-5 gap-1">
              {[
                "🎬",
                "🍿",
                "🎥",
                "🎞️",
                "⭐",
                "❤️",
                "👏",
                "🔥",
                "💯",
                "🤯",
                "😂",
                "😍",
                "😭",
                "😱",
                "🤔",
                "🏆",
                "🎭",
                "💔",
                "👀",
                "👍",
              ].map((emoji) => (
                <button
                  className="rounded p-2 text-xl hover:bg-accent"
                  key={emoji}
                  disabled={body.length + emoji.length > 500}
                  onClick={() => edit({ ...draft, body: body + emoji })}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
        {state.data && <Photo onChange={setPhoto} />}
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={spoiler}
            disabled={busy}
            onChange={(e) => edit({ ...draft, spoiler: e.target.checked })}
          />{" "}
          Spoiler
        </label>
        <small className="ml-auto text-muted-foreground">
          {body.length >= 400 ? body.length + "/500" : ""}
        </small>
        {plain && (
          <Button
            disabled={busy || !body.trim()}
            onClick={() =>
              writer.mutate(
                { action: "publish", body: body.trim(), spoiler },
                {
                  onSuccess: () => {
                    toast.success(tr ? "Gönderi paylaşıldı" : "Post published");
                    reset();
                  },
                },
              )
            }
          >
            {writer.isPending ? (tr ? "Paylaşılıyor…" : "Posting…") : tr ? "Paylaş" : "Post"}
          </Button>
        )}
        {state.data && (
          <Button
            disabled={busy || (!body.trim() && !photo)}
            onClick={() =>
              send(
                "publish",
                { body: body.trim(), photo: photo || null, spoiler, ...target, repost: false },
                reset,
              )
            }
          >
            {tr ? "Paylaş" : "Post"}
          </Button>
        )}
      </div>
      {state.isError && !plain && <p className="text-xs text-muted-foreground">{reason}</p>}
      {plain && writer.isError && (
        <p role="alert" className="text-sm text-destructive">
          {tr
            ? "Gönderi yayınlanamadı. Metnin burada, tekrar deneyebilirsin."
            : "Post failed. Your text is still here. Try again."}
        </p>
      )}
      {film && (
        <ReviewComposer
          open
          onOpenChange={(v) => {
            if (!v) setFilm(null);
          }}
          filmTitle={film.title}
          draft={{ body, containsSpoilers: spoiler }}
          getFilmId={async () => (await ensure({ data: { ref: film.ref } })).id}
          onPosted={reset}
        />
      )}
    </section>
  );
}
export function Repost({ target }: { target: { original?: string; review?: string } }) {
  const { state, send, busy, tr } = useSocial();
  const [open, setOpen] = useState(false);
  if (target.original?.includes("_") || (target.review && !state.data))
    return <RepostButton target={target.original ?? target.review!} />;
  if (!state.data) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Repeat2 /> Repost
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{tr ? "Yeniden paylaş" : "Repost"}</DialogTitle>
        <Button
          disabled={busy}
          onClick={() =>
            send(
              "publish",
              { ...target, repost: true, body: "", photo: null, spoiler: false },
              () => setOpen(false),
            )
          }
        >
          Repost
        </Button>
        <p>{tr ? "Alıntıla" : "Quote"}</p>
        <Compose target={target} done={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
export function PostCard({ post, embedded = false }: { post: Post; embedded?: boolean }) {
  const { send: rpc, tr, busy: sending, userId } = useSocial();
  const plain = post.id.includes("_");
  const writer = useTextWriter(tr);
  const busy = sending || writer.isPending;
  function send(action: "like" | "reply", payload: object, done?: () => void) {
    if (plain) writer.mutate({ action, ...payload } as TextAction, { onSuccess: () => done?.() });
    else rpc(action, payload, done);
  }
  const { prefs, update } = useLibrary();
  const [reveal, setReveal] = useState(false),
    [comments, setComments] = useState(false),
    [body, setBody] = useState(""),
    [parent, setParent] = useState<string | null>(null);
  const fetchText = useServerFn(readText);
  const discussion = useQuery({
    queryKey: ["text-posts", userId, "thread", post.id],
    queryFn: () => fetchText({ data: { id: post.id, offset: 0 } }),
    enabled: plain && comments,
    retry: 1,
  });
  const replies = plain ? (discussion.data?.items[0]?.replies ?? []) : post.replies;
  const saved = "post:" + post.id;
  const pinned = prefs.pins.includes(saved);
  return (
    <InteractiveCard
      open={embedded || comments ? null : () => setComments(true)}
      liked={post.liked}
      reduced={prefs.motion}
      toggle={
        embedded || busy || !userId || (post.spoiler && !reveal)
          ? null
          : () => send("like", { post: post.id, liked: !post.liked })
      }
      className="space-y-3 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]"
    >
      <Link
        className="flex items-center gap-2 text-sm"
        to="/u/$username"
        params={{ username: post.author.username }}
      >
        <MemberAvatar name={post.author.name} src={post.author.photo} />
        <strong>{post.author.name}</strong> @{post.author.username}
      </Link>
      <small className="text-muted-foreground">
        {post.repost ? "↻ Repost · " : ""}
        {new Date(post.created).toLocaleString(tr ? "tr" : "en")}
      </small>
      {post.spoiler && !reveal ? (
        <Button variant="outline" onClick={() => setReveal(true)}>
          {tr ? "Spoiler · Göster" : "Spoiler · Reveal"}
        </Button>
      ) : (
        <>
          <CardText
            key={post.body}
            body={post.body}
            tr={tr}
            full={comments}
            className="whitespace-pre-wrap"
          />
          {post.photo && (
            <img
              className="max-h-[32rem] rounded-lg object-contain"
              src={post.photo}
              alt={tr ? "Gönderi fotoğrafı" : "Post photo"}
            />
          )}
        </>
      )}
      {post.review && (
        <Link className="block underline" to="/review/$id" params={{ id: post.review }}>
          {tr ? "İncelemeyi aç" : "Open review"}
        </Link>
      )}
      {post.original && !embedded && <PostCard embedded post={post.original} />}
      {!embedded && (
        <>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={post.liked}
              disabled={busy}
              onClick={() => send("like", { post: post.id, liked: !post.liked })}
            >
              <Heart className={post.liked ? "fill-primary text-primary" : ""} />
              {post.likes}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setComments(!comments)}>
              <MessageCircle />
              {post.replyCount ?? post.replies.length}
            </Button>
            <Repost target={{ original: post.id }} />
            {plain && post.author.id === userId && (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(tr ? "Gönderi ve yanıtları silinsin mi?" : "Delete post and replies?")
                  )
                    writer.mutate(
                      { action: "delete", post: post.id },
                      {
                        onSuccess: () =>
                          update((current) => ({
                            pins: current.pins.filter((v) => v !== saved),
                            saved: current.saved.filter((v) => v !== saved),
                          })),
                      },
                    );
                }}
              >
                {tr ? "Sil" : "Delete"}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={prefs.saved.includes(saved)}
              onClick={() =>
                update({
                  saved: prefs.saved.includes(saved)
                    ? prefs.saved.filter((s) => s !== saved)
                    : [saved, ...prefs.saved],
                })
              }
            >
              {prefs.saved.includes(saved) ? (tr ? "Kaydedildi" : "Saved") : tr ? "Kaydet" : "Save"}
            </Button>
            {post.author.id === userId && (
              <Button
                variant="ghost"
                size="sm"
                disabled={!pinned && prefs.pins.length >= 3}
                onClick={() =>
                  update({
                    pins: pinned ? prefs.pins.filter((p) => p !== saved) : [saved, ...prefs.pins],
                  })
                }
              >
                {pinned ? (tr ? "Kaldır" : "Unpin") : tr ? "Sabitle" : "Pin"}
              </Button>
            )}
          </div>
          {comments && (
            <div data-card-control className="space-y-2">
              {plain && discussion.isPending && <p>…</p>}
              {plain && discussion.isError && (
                <button onClick={() => void discussion.refetch()}>
                  {tr ? "Tekrar dene" : "Retry"}
                </button>
              )}
              {plain && (post.replyCount ?? 0) > 30 && (
                <small>{tr ? "Son 30 yorum" : "Latest 30 comments"}</small>
              )}
              {replies.map((c) => (
                <div key={c.id} className={c.parent ? "ml-5 border-l pl-3" : ""}>
                  <strong>{c.author.name}</strong> {c.body}
                  <Button variant="ghost" size="sm" onClick={() => setParent(c.id)}>
                    {tr ? "Yanıtla" : "Reply"}
                  </Button>
                </div>
              ))}
              {parent && (
                <button onClick={() => setParent(null)}>
                  ↳ {replies.find((c) => c.id === parent)?.author.name} ×
                </button>
              )}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (body.trim())
                    send("reply", { post: post.id, parent, body: body.trim() }, () => {
                      setBody("");
                      setParent(null);
                    });
                }}
              >
                <Input
                  maxLength={2000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={tr ? "Yorum yaz" : "Comment"}
                />
                <Button disabled={busy || !body.trim()}>{tr ? "Gönder" : "Send"}</Button>
              </form>
            </div>
          )}
        </>
      )}
    </InteractiveCard>
  );
}
export function Posts({ filter }: { filter: Record<string, string> }) {
  const { userId, state, tr } = useSocial();
  const { prefs } = useLibrary();
  const q = useInfiniteQuery({
    queryKey: ["posts", userId, filter],
    queryFn: ({ pageParam }) => community<Post[]>("posts", { ...filter, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === 30 ? pages.length : undefined),
    enabled: !!state.data,
  });
  const fetchText = useServerFn(readText);
  const plain =
    (state.error?.message === "unavailable" || !!state.data) &&
    filter["type"] !== "media" &&
    (!filter["id"] || filter["id"].includes("_"));
  const text = useInfiniteQuery({
    queryKey: ["text-posts", userId, filter],
    queryFn: ({ pageParam }) => fetchText({ data: { ...filter, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: plain && !!userId,
    staleTime: 15000,
    retry: 1,
  });
  const rows =
    text.data?.pages.flatMap((p) => p.items).filter((p) => !prefs.muted.includes(p.author.id)) ??
    [];
  if (!state.data && !plain) return null;
  return (
    <div className="space-y-4 empty:hidden">
      {plain && rows.map((p) => <PostCard key={p.id} post={p} />)}
      {plain && text.isError && (
        <button
          className="text-sm text-muted-foreground underline"
          onClick={() => void text.refetch()}
        >
          {tr ? "Metin gönderileri yüklenemedi · Tekrar dene" : "Could not load posts · Retry"}
        </button>
      )}
      {plain && text.hasNextPage && (
        <More
          busy={text.isFetching}
          failed={text.isFetchNextPageError}
          load={() => void text.fetchNextPage()}
        />
      )}
      {q.isError ? (
        <Button variant="outline" onClick={() => void q.refetch()}>
          {tr ? "Tekrar dene" : "Retry"}
        </Button>
      ) : (
        q.data?.pages
          .flat()
          .filter((p) => !prefs.muted.includes(p.author.id))
          .map((p) => <PostCard key={p.id} post={p} />)
      )}
      {q.hasNextPage && (
        <More
          busy={q.isFetching}
          failed={q.isFetchNextPageError}
          load={() => void q.fetchNextPage()}
        />
      )}
    </div>
  );
}
