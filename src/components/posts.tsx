import { PrivacyLink } from "@/components/privacy-link";
import { EditHistory } from "./edit-history";
import { History } from "lucide-react";
import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { ImageSource } from "./image-source";
import { useTapMenu } from "@/hooks/use-tap-menu";
import { displayDate } from "@/lib/display-date";
import { OfficialMark, ManageItem } from "./official";
import { PostLikes } from "./post-likes";
import { FilmName } from "@/components/film-name";
import { SendPost } from "./send-post";
import { SpoilerToggle } from "@/components/spoiler-toggle";
import { Stars } from "./stars";
import { useExclusions } from "@/hooks/use-exclusions";
import { Globe2, Users, MessageCircleOff, ChevronDown, Pin } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu";
import { Report } from "@/components/report";
import { EmojiPicker } from "@/components/emoji-picker";
import { RepostButton } from "./reposts";
import { loadPostPhotos, readText, writeText, type TextAction } from "@/lib/text-posts.functions";
import { type InfiniteData, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mentions } from "@/components/mentions";
import { InteractiveCard, CardText } from "./card-interactions";
import { useMe } from "@/hooks/use-me";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import {
  Heart,
  Repeat2,
  MessageCircle,
  Bookmark,
  Link2,
  Pencil,
  Trash2,
  EyeOff,
  VolumeX,
  Flag,
} from "lucide-react";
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

export function Photo({
  onChange,
  limit = 1,
  processing,
}: {
  onChange: (s: string) => void;
  limit?: number;
  processing?: (value: boolean) => void;
}) {
  const tr = useLang().lang === "tr";
  return (
    <ImageSource
      multiple={limit > 1}
      onChange={async (e) => {
        const files = Array.from(e.target.files ?? []);
        if (!files.length) return;
        if (files.length > limit)
          toast.info(
            tr
              ? "En fazla " + limit + " fotoğraf daha ekleyebilirsin."
              : "You can add " + limit + " more photos.",
          );
        processing?.(true);
        e.target.value = "";
        for (const file of files.slice(0, limit))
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
        processing?.(false);
      }}
    />
  );
}
type FilmPickerProps =
  | { pick: (f: FilmLite) => void; multi?: never }
  | {
      pick?: never;
      multi: {
        max: number;
        existing: string[];
        busy: boolean;
        save: (refs: string[], done: () => void) => void;
      };
    };
export function FilmPicker({ pick, multi }: FilmPickerProps) {
  const [selected, select] = useState<FilmLite[]>([]);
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
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (multi?.busy) return;
        setOpen(v);
        select([]);
        setValue("");
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={multi?.busy} size="sm" variant="outline">
          {multi ? (lang === "tr" ? "+ Film seç" : "+ Select films") : "+ Film"}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[85dvh] w-[calc(100%-1.5rem)] min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden grid-rows-[auto_auto_minmax(0,1fr)_auto] rounded-2xl bg-card p-4"
        aria-describedby={undefined}
      >
        <DialogTitle>{t("Search films")}</DialogTitle>
        <Input
          aria-label={t("Search films")}
          type="search"
          value={value}
          maxLength={100}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="min-w-0 space-y-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          {films.isError ? (
            t("Search failed.")
          ) : !films.data ? (
            <CineLoading compact />
          ) : !films.data.results.length ? (
            t("No films found")
          ) : (
            films.data.results.map((f) => (
              <button
                type="button"
                key={f.ref}
                disabled={
                  !!multi &&
                  (multi.busy ||
                    multi.existing.includes(f.ref) ||
                    (selected.length >= multi.max && !selected.some((v) => v.ref === f.ref)))
                }
                aria-pressed={multi ? selected.some((v) => v.ref === f.ref) : undefined}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left hover:bg-muted aria-pressed:bg-primary/20 disabled:opacity-40"
                onClick={() => {
                  if (multi) {
                    select((old) =>
                      old.some((v) => v.ref === f.ref)
                        ? old.filter((v) => v.ref !== f.ref)
                        : [...old, f],
                    );
                    return;
                  }
                  pick(f);
                  setOpen(false);
                }}
              >
                <Poster
                  filmRef={f.ref}
                  title={f.title}
                  src={f.posterUrl}
                  className="w-10 shrink-0"
                />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <FilmName filmRef={f.ref} title={f.title} inline /> · {f.year}
                </span>
                {multi &&
                  (selected.some((v) => v.ref === f.ref) || multi.existing.includes(f.ref)) && (
                    <span className="ml-auto text-destructive">✓</span>
                  )}
              </button>
            ))
          )}
        </div>
        {multi && (
          <div className="min-w-0 space-y-2 border-t pt-3">
            <div className="flex max-h-[18dvh] flex-wrap gap-1 overflow-y-auto overscroll-contain">
              {selected.map((f) => (
                <button
                  key={f.ref}
                  type="button"
                  disabled={multi.busy}
                  onClick={() => select((old) => old.filter((v) => v.ref !== f.ref))}
                  className="flex max-w-full min-w-0 items-center gap-2 rounded-full bg-accent px-3 py-1 text-xs"
                >
                  <span className="truncate">{f.title}</span> ×
                </button>
              ))}
            </div>
            <Button
              className="w-full"
              disabled={multi.busy || !selected.length || selected.length > multi.max}
              onClick={() =>
                multi.save(
                  selected.map((f) => f.ref),
                  () => {
                    setOpen(false);
                    setValue("");
                    select([]);
                  },
                )
              }
            >
              {multi.busy ? "…" : lang === "tr" ? "Oylamaya ekle" : "Add to poll"} ·{" "}
              {selected.length}/{multi.max}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
function useTextWriter(tr: boolean) {
  const qc = useQueryClient();
  const write = useServerFn(writeText);
  return useMutation({
    mutationFn: (data: TextAction) => write({ data }),
    onSuccess: (saved, action) => {
      if (action.action !== "like" && action.action !== "likeReply" && action.action !== "vote")
        void qc.invalidateQueries({ queryKey: ["office"] });
      if (action.action === "publish" && typeof saved === "object" && saved) {
        const me = saved.author.id;
        type Page = { items: Post[]; next: number | null };
        qc.setQueriesData<InfiniteData<Page>>(
          {
            queryKey: ["text-posts", me, "stream"],
            predicate: ({ queryKey }) => !queryKey[4] || queryKey[4] === me,
          },
          (old) => {
            if (
              !old?.pages.length ||
              old.pages.some((p) => p.items.some((post) => post.id === saved.id))
            )
              return old;
            return {
              ...old,
              pages: old.pages.map((page, i) => ({
                ...page,
                items: i === 0 ? [saved, ...page.items] : page.items,
                next: page.next === null ? null : page.next + 1,
              })),
            };
          },
        );
        void qc.invalidateQueries({ queryKey: ["text-posts", me, "stream"] });
        return;
      }
      return Promise.all([
        action.action === "edit" &&
          qc.invalidateQueries({
            queryKey: ["post-images"],
            predicate: (q) => q.queryKey[2] === action.post,
          }),
        qc.invalidateQueries({ queryKey: ["text-posts"] }),
        qc.invalidateQueries({ queryKey: ["reviews", "reposts"] }),
      ]);
    },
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
  const plain = state.error?.message === "unavailable";
  const [processing, setProcessing] = useState(false);
  const busy = processing || sending || writer.isPending;
  const editor = useRef<HTMLTextAreaElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const photoKey = draftKey + ":photos";
  const [photos, setPhotos] = useState<string[]>(() => {
    try {
      const values: unknown = draftKey && JSON.parse(sessionStorage.getItem(photoKey) ?? "[]");
      return Array.isArray(values)
        ? values
            .filter((v) => typeof v === "string" && v.startsWith("data:image/jpeg;base64,"))
            .slice(0, 4)
        : [];
    } catch {
      return [];
    }
  });
  const [draft, setDraft] = useState(() => {
    try {
      const value = draftKey && JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (typeof value?.body === "string")
        return {
          body: String(value.body).slice(0, 500),
          spoiler: value.spoiler === true,
          audience: (value.audience === "following" || value.audience === "closed"
            ? value.audience
            : "everyone") as AudienceValue,
          poll:
            Array.isArray(value.poll) &&
            value.poll.length >= 2 &&
            value.poll.length <= 4 &&
            value.poll.every((v: unknown) => typeof v === "string" && v.length <= 60)
              ? (value.poll as string[])
              : [],
        };
    } catch {
      /* Storage may be disabled. */
    }
    return {
      body: "",
      spoiler: false,
      audience: "everyone" as AudienceValue,
      poll: [] as string[],
    };
  });
  const { body, spoiler, audience, poll } = draft;
  const photo = photos[0];
  const hasDraft = !!(body || spoiler || poll.length || audience !== "everyone" || photo);
  const [stored, setStored] = useState(true);
  const [imagesStored, setImagesStored] = useState(true);
  // Keep large images out of the per-keystroke save.
  useEffect(() => {
    if (!draftKey) return;
    try {
      if (photos.length) sessionStorage.setItem(photoKey, JSON.stringify(photos));
      else sessionStorage.removeItem(photoKey);
      setImagesStored(true);
    } catch {
      try {
        sessionStorage.removeItem(photoKey);
      } catch {
        /* blocked storage */
      }
      setImagesStored(false);
    }
  }, [photos, photoKey, draftKey]);
  function edit(next: typeof draft) {
    setDraft(next);
    if (!draftKey) return;
    try {
      if (next.body || next.spoiler || next.poll.length || next.audience !== "everyone")
        sessionStorage.setItem(draftKey, JSON.stringify(next));
      else sessionStorage.removeItem(draftKey);
      setStored(true);
    } catch {
      setStored(false);
    }
  }
  function setAudience(value: AudienceValue) {
    edit({ ...draft, audience: value });
  }
  function setPoll(value: string[]) {
    edit({ ...draft, poll: value });
  }
  function discard() {
    edit({ body: "", spoiler: false, poll: [], audience: "everyone" });
    try {
      sessionStorage.removeItem(photoKey);
    } catch {
      /* blocked storage */
    }
    setPhotos([]);
  }
  const [film, setFilm] = useState<FilmLite | null>(null);
  const ensure = useServerFn(ensureFilm);
  function reset() {
    discard();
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
          ref={editor}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              submit.current?.click();
            }
          }}
          rows={body ? 4 : 2}
          disabled={busy}
          className="min-h-12 border-none bg-transparent md:text-base shadow-none "
          maxLength={500}
          value={body}
          onChange={(e) => edit({ ...draft, body: e.target.value })}
          placeholder={
            tr ? "Sinema hakkında ne düşünüyorsun?" : "What’s on your mind about movies?"
          }
        />
      </div>
      <PrivacyLink area="post" />
      <Mentions body={body} max={500} change={(v) => edit({ ...draft, body: v })} />
      {hasDraft && (
        <div className="flex gap-2 items-center justify-between text-xs text-muted-foreground">
          <span role="status">
            {!imagesStored && photos.length
              ? tr
                ? "Fotoğraflar saklanamadı. Yenilersen ekler kaybolur."
                : "Photos could not be saved and will be lost on reload."
              : stored
                ? tr
                  ? "Taslak bu sekmede saklandı"
                  : "Draft saved in this tab"
                : tr
                  ? "Taslak kaydedilemedi"
                  : "Draft not saved"}
          </span>
          <button
            disabled={busy}
            className="hover:underline"
            onClick={() => {
              if (confirm(tr ? "Taslak ve ekleri silinsin mi?" : "Discard draft and attachments?"))
                discard();
            }}
          >
            {tr ? "Taslağı sil" : "Discard draft"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {photos.map((src, i) => (
          <button
            key={i}
            disabled={busy}
            onClick={() => setPhotos(photos.filter((_, j) => i !== j))}
          >
            <img className="h-24 w-24 rounded-lg object-cover" src={src} alt="" />
            {tr ? "Kaldır" : "Remove"} ×
          </button>
        ))}
      </div>
      {poll.map((v, i) => (
        <Input
          key={i}
          maxLength={60}
          disabled={busy}
          placeholder={(tr ? "Seçenek " : "Option ") + (i + 1)}
          value={v}
          onChange={(e) => setPoll(poll.map((x, j) => (i === j ? e.target.value : x)))}
        />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {!target && !photo && !poll.length && <FilmPicker pick={setFilm} />}
        <EmojiPicker
          editor={editor}
          body={body}
          max={500}
          disabled={busy}
          change={(value) => edit({ ...draft, body: value })}
        />

        <SpoilerToggle
          checked={spoiler}
          disabled={busy}
          onChange={(value) => edit({ ...draft, spoiler: value })}
        />
        {!busy && photos.length < (plain ? 4 : state.data ? 1 : 0) && (
          <Photo
            processing={setProcessing}
            limit={plain ? 4 - photos.length : 1}
            onChange={(src) => setPhotos((old) => [...old, src].slice(0, plain ? 4 : 1))}
          />
        )}
        {plain && (
          <>
            <button
              className="text-sm"
              disabled={busy}
              onClick={() => setPoll(poll.length ? [] : ["", ""])}
            >
              {poll.length ? "× " : "+ "}
              {tr ? "Anket" : "Poll"}
            </button>
            {poll.length > 0 && poll.length < 4 && (
              <button disabled={busy} onClick={() => setPoll([...poll, ""])}>
                {tr ? "+ Seçenek" : "+ Option"}
              </button>
            )}
            <Audience value={audience} change={setAudience} tr={tr} />
          </>
        )}
        {processing && (
          <small role="status">{tr ? "Fotoğraf hazırlanıyor…" : "Processing photo…"}</small>
        )}
        <small className="ml-auto text-muted-foreground">
          {body.length >= 400 ? body.length + "/500" : ""}
        </small>
        {plain && (
          <Button
            ref={submit}
            disabled={
              busy ||
              (!body.trim() && !photo) ||
              poll.some((v) => !v.trim()) ||
              new Set(poll.map((v) => v.trim())).size !== poll.length
            }
            onClick={() =>
              writer.mutate(
                {
                  action: "publish",
                  body: body.trim(),
                  spoiler,
                  ...(photo ? { photos } : {}),
                  ...(target ? { quote: target.original ?? target.review } : {}),
                  ...(poll.length ? { poll } : {}),
                  ...(audience !== "everyone" ? { audience } : {}),
                },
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
            ref={submit}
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
          filmRef={film.ref}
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
    return (
      <>
        <RepostButton target={target.original ?? target.review!} />
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="ghost">
              {tr ? "Alıntıla" : "Quote"}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle>{tr ? "Alıntıla" : "Quote"}</DialogTitle>
            <Compose target={target} done={() => setOpen(false)} />
            <Quote id={target.original ?? target.review!} />
          </DialogContent>
        </Dialog>
      </>
    );
  if (!state.data) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Repeat2 /> {tr ? "Yeniden paylaş" : "Repost"}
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
          {tr ? "Yeniden paylaş" : "Repost"}
        </Button>
        <p>{tr ? "Alıntıla" : "Quote"}</p>
        <Compose target={target} done={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
export function PostCard({
  post,
  feedPin = false,
  embedded = false,
  expanded = false,
}: {
  expanded?: boolean;
  feedPin?: boolean;
  post: Post;
  embedded?: boolean;
}) {
  const { send: rpc, tr, busy: sending, userId } = useSocial();
  const commentEditor = useRef<HTMLTextAreaElement>(null);
  const menuTap = useTapMenu();
  const plain = post.id.includes("_");
  const writer = useTextWriter(tr);
  const busy = sending || writer.isPending;
  function send(action: "like" | "reply", payload: object, done?: () => void) {
    if (plain) writer.mutate({ action, ...payload } as TextAction, { onSuccess: () => done?.() });
    else rpc(action, payload, done);
  }
  const { prefs, update } = useLibrary();
  const [reveal, setReveal] = useState(false),
    [comments, setComments] = useEntryState("comments." + post.id, expanded),
    [spoiler, setSpoiler] = useState(false),
    [body, setBody] = useState(""),
    [parent, setParent] = useState<string | null>(null);
  const fetchText = useServerFn(readText);
  const discussion = useInfiniteQuery({
    queryKey: ["text-posts", userId, "thread", post.id],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchText({ data: { id: post.id, offset: 0, replyOffset: pageParam } }),
    getNextPageParam: (last, pages) => (last.items[0]?.moreReplies ? pages.length * 25 : undefined),
    enabled: plain && comments,
    retry: 1,
  });
  const replies = plain
    ? (discussion.data?.pages
        .slice()
        .reverse()
        .flatMap((p) => p.items[0]?.replies ?? []) ?? [])
    : post.replies;
  const saved = "post:" + post.id;
  const pinned = prefs.pins.includes(saved);
  const mine = post.author.id === userId;
  const [dialog, setDialog] = useState<"edit" | "report" | "history" | null>(null);
  const copyLabel = tr ? "Bağlantıyı kopyala" : "Copy link";
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin + "/feed?tab=post&post=" + post.id);
      toast.success(tr ? "Bağlantı kopyalandı" : "Link copied");
    } catch {
      toast.error(tr ? "Kopyalanamadı" : "Copy failed");
    }
  }
  function removePost() {
    if (confirm(tr ? "Gönderi ve yanıtları silinsin mi?" : "Delete post and replies?"))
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
  }
  function hidePost() {
    update({ hiddenReviews: [...new Set([...prefs.hiddenReviews, post.id])] });
    toast(tr ? "Akıştan gizlendi" : "Hidden from feed", {
      action: {
        label: tr ? "Geri al" : "Undo",
        onClick: () => {
          update((current) => ({
            hiddenReviews: current.hiddenReviews.filter((id) => id !== post.id),
          }));
        },
      },
    });
  }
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
      className="space-y-2 rounded-xl border bg-card p-4 sm:space-y-3 [overflow-wrap:anywhere]"
    >
      {feedPin && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Pin aria-hidden="true" className="size-3.5 rotate-45 text-primary" />
          {tr ? "Sabitlenmiş gönderi" : "Pinned post"}
        </div>
      )}
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-[36px_minmax(0,1fr)] items-center gap-x-2 sm:flex sm:flex-wrap sm:gap-2">
          <Link
            className="contents min-w-0 items-center gap-2 text-sm sm:flex"
            to="/u/$username"
            params={{ username: post.author.username }}
          >
            <MemberAvatar
              name={post.author.name}
              src={post.author.photo}
              className="row-span-2 size-9"
            />
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <strong className="truncate text-sm leading-tight">{post.author.name}</strong>
              <OfficialMark id={post.author.id} />
            </span>
            <span className="hidden truncate text-muted-foreground sm:inline">
              @{post.author.username}
            </span>
          </Link>
          <time
            dateTime={post.created}
            title={displayDate(post.created, tr, "stamp")}
            className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-tight text-muted-foreground"
          >
            <span className="max-w-full truncate sm:hidden">@{post.author.username}</span>
            <span className="whitespace-nowrap">
              <span className="sm:hidden" aria-hidden="true">
                ·{" "}
              </span>
              {post.repost ? "↻ Repost · " : ""}
              {displayDate(post.created, tr)}
              {post.edited && (tr ? " · düzenlendi" : " · edited")}
            </span>
          </time>
        </div>
        {!embedded && (plain || !mine) && (
          <DropdownMenu {...menuTap.root}>
            <DropdownMenuTrigger
              {...menuTap.trigger}
              className="shrink-0 cursor-pointer rounded-lg px-2 py-1 hover:bg-muted"
              aria-label={tr ? "Gönderi seçenekleri" : "Post options"}
            >
              •••
            </DropdownMenuTrigger>
            <DropdownMenuContent
              data-card-control
              align="end"
              className="[&_[role=menuitem]]:cursor-pointer [&_svg]:size-4"
            >
              {plain && (
                <ManageItem
                  author={post.author.id}
                  body={post.body}
                  target={{ kind: "post", ref: post.id }}
                />
              )}
              {mine && plain && (
                <>
                  {post.edited && (
                    <DropdownMenuItem onSelect={() => setDialog("history")}>
                      <History />
                      {tr ? "Düzenleme geçmişi" : "Edit history"}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem disabled={busy} onSelect={() => setDialog("edit")}>
                    <Pencil />
                    {tr ? "Düzenle" : "Edit"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={busy}
                    className="text-destructive focus:text-destructive"
                    onSelect={removePost}
                  >
                    <Trash2 />
                    {tr ? "Sil" : "Delete"}
                  </DropdownMenuItem>
                </>
              )}
              {plain && (
                <DropdownMenuItem onSelect={copyLink}>
                  <Link2 />
                  {copyLabel}
                </DropdownMenuItem>
              )}
              {!mine && (
                <>
                  <DropdownMenuItem onSelect={hidePost}>
                    <EyeOff />
                    {tr ? "Akıştan gizle" : "Hide from feed"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      update({ muted: [...new Set([...prefs.muted, post.author.id])] })
                    }
                  >
                    <VolumeX />
                    {tr ? "Sessize al" : "Mute"} @{post.author.username}
                  </DropdownMenuItem>
                  {plain && (
                    <DropdownMenuItem onSelect={() => setDialog("report")}>
                      <Flag />
                      {tr ? "Şikâyet et" : "Report"}
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {mine && dialog === "history" && <EditHistory id={post.id} close={() => setDialog(null)} />}
        {mine && dialog === "edit" && <EditPost post={post} close={() => setDialog(null)} />}
        {!mine && dialog === "report" && (
          <Report
            subject={{ kind: "post", id: post.id }}
            control={{
              open: true,
              change: (v) => {
                if (!v) setDialog(null);
              },
            }}
          />
        )}
      </div>
      {post.spoiler && !reveal ? (
        <Button variant="outline" onClick={() => setReveal(true)}>
          {tr ? "Spoiler · Göster" : "Spoiler · Reveal"}
        </Button>
      ) : (
        <>
          <CardText
            resumeId={"post." + post.id}
            key={post.body}
            body={post.body}
            tr={tr}
            full={comments}
            className="whitespace-pre-wrap"
          />
          {!!post.photoCount && <Gallery id={post.id} />}
          {post.poll && (
            <div data-card-control className="grid gap-2">
              {post.poll.options.map((v, i) => (
                <Button
                  key={i}
                  variant={post.poll!.choice === i ? "default" : "outline"}
                  className="h-auto whitespace-normal justify-between"
                  disabled={embedded || busy || (post.poll!.choice ?? -1) >= 0}
                  onClick={() =>
                    writer.mutate({
                      action: "vote",
                      post: post.id,
                      choice: i,
                      options: post.poll!.options,
                    })
                  }
                >
                  {v}
                  <span>{post.poll!.counts[i]}</span>
                </Button>
              ))}
            </div>
          )}
          {post.photo && (
            <img
              className="max-h-[32rem] rounded-lg object-contain"
              src={post.photo}
              alt={tr ? "Gönderi fotoğrafı" : "Post photo"}
            />
          )}
        </>
      )}
      {!embedded &&
        (post.quote ? (
          <Quote id={post.quote} />
        ) : post.review ? (
          <Quote id={post.review} />
        ) : post.original ? (
          post.repost ? (
            <PostCard embedded post={post.original} />
          ) : (
            <Quote id={post.original.id} original={post.original} />
          )
        ) : null)}
      {!embedded && (
        <>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="size-8 cursor-pointer rounded-full p-0"
              aria-label={post.liked ? (tr ? "Beğeniyi kaldır" : "Unlike") : tr ? "Beğen" : "Like"}
              aria-pressed={post.liked}
              disabled={busy}
              onClick={() => send("like", { post: post.id, liked: !post.liked })}
            >
              <Heart className={post.liked ? "fill-primary text-primary" : ""} />
            </Button>
            {plain ? (
              <PostLikes count={post.likes} target={post.id} tr={tr} viewer={userId} />
            ) : (
              <span className="self-center text-xs">{post.likes}</span>
            )}
            <Button size="sm" variant="ghost" onClick={() => setComments(!comments)}>
              <MessageCircle />
              {post.replyCount ?? post.replies.length}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1 border-t border-border pt-2">
            <Repost target={{ original: post.id }} />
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
              <Bookmark className={prefs.saved.includes(saved) ? "fill-current" : ""} />
              {prefs.saved.includes(saved) ? (tr ? "Kaydedildi" : "Saved") : tr ? "Kaydet" : "Save"}
            </Button>
            {plain && <SendPost target={post.id} />}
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
              {plain && discussion.isPending && <CineLoading compact />}
              {plain && discussion.isError && (
                <button onClick={() => void discussion.refetch()}>
                  {tr ? "Tekrar dene" : "Retry"}
                </button>
              )}
              {discussion.hasNextPage && (
                <button
                  disabled={discussion.isFetching}
                  onClick={() => void discussion.fetchNextPage()}
                >
                  {tr ? "Önceki yorumlar" : "Older comments"}
                </button>
              )}
              {thread(replies.filter((r) => !prefs.muted.includes(r.author.id))).map(
                ({ row, depth }) => (
                  <div
                    key={row.id}
                    style={{ marginInlineStart: Math.min(3, depth) * 14 }}
                    className="border-l pl-2"
                  >
                    <Response
                      post={post}
                      row={row}
                      reply={() => {
                        setParent(row.id);
                        commentEditor.current?.focus();
                      }}
                    />
                  </div>
                ),
              )}
              {post.canReply === false ? (
                <small>{tr ? "Bu gönderiye yanıt veremiyorsun." : "Replies are restricted."}</small>
              ) : (
                <>
                  {plain && (
                    <SpoilerToggle checked={spoiler} disabled={busy} onChange={setSpoiler} />
                  )}
                  {parent && (
                    <button onClick={() => setParent(null)}>
                      ↳ {replies.find((c) => c.id === parent)?.author.name} ×
                    </button>
                  )}
                  <PrivacyLink area="post" />
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (body.trim())
                        send(
                          "reply",
                          {
                            post: post.id,
                            parent,
                            body: body.trim(),
                            ...(plain ? { spoiler } : {}),
                          },
                          () => {
                            setSpoiler(false);
                            setBody("");
                            setParent(null);
                          },
                        );
                    }}
                  >
                    <Textarea
                      rows={1}
                      className="min-h-10 min-w-0 flex-1 rounded-xl bg-muted"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          e.currentTarget.form?.requestSubmit();
                        }
                      }}
                      ref={commentEditor}
                      maxLength={2000}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder={tr ? "Yorum yaz" : "Comment"}
                    />
                    <EmojiPicker
                      editor={commentEditor}
                      body={body}
                      max={2000}
                      change={setBody}
                      disabled={busy}
                    />
                    <Button disabled={busy || !body.trim()}>{tr ? "Gönder" : "Send"}</Button>
                  </form>
                </>
              )}
            </div>
          )}
        </>
      )}
    </InteractiveCard>
  );
}
export function Posts({
  filter,
  preview = false,
}: {
  filter: Record<string, string>;
  preview?: boolean;
}) {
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
    (!filter["id"] || filter["id"].includes("_"));
  const text = useInfiniteQuery({
    queryKey: ["text-posts", userId, filter],
    queryFn: ({ pageParam }) =>
      fetchText({
        data: {
          ...filter,
          media: filter["type"] === "media",
          personal:
            filter["type"] === "likes"
              ? "likes"
              : filter["type"] === "replies"
                ? "replies"
                : undefined,
          offset: pageParam,
        },
      }),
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
      {plain &&
        filter["type"] === "media" &&
        text.isSuccess &&
        !text.hasNextPage &&
        !rows.length &&
        !q.data?.pages.flat().length && (
          <p className="text-sm text-muted-foreground">
            {tr ? "Henüz fotoğraf yok" : "No photos yet"}
          </p>
        )}
      {plain && filter["id"] && text.isSuccess && !rows.length && (
        <small>{tr ? "Gönderi kullanılamıyor" : "Post unavailable"}</small>
      )}
      {plain &&
        rows
          .slice(0, preview ? 3 : undefined)
          .map((p) => (
            <PostCard
              key={p.id}
              expanded={filter["open"] === "yes" || filter["type"] === "replies"}
              post={p}
            />
          ))}
      {plain && text.isError && (
        <button
          className="text-sm text-muted-foreground underline"
          onClick={() => void text.refetch()}
        >
          {tr ? "Metin gönderileri yüklenemedi · Tekrar dene" : "Could not load posts · Retry"}
        </button>
      )}
      {!preview && plain && text.hasNextPage && (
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
          .slice(0, preview ? 3 : undefined)
          .map((p) => <PostCard key={p.id} post={p} />)
      )}
      {!preview && q.hasNextPage && (
        <More
          busy={q.isFetching}
          failed={q.isFetchNextPageError}
          load={() => void q.fetchNextPage()}
        />
      )}
    </div>
  );
}

type AudienceValue = NonNullable<Post["audience"]>;
function Audience({
  value,
  change,
  tr,
}: {
  value: AudienceValue;
  change: (v: AudienceValue) => void;
  tr: boolean;
}) {
  const options = {
    everyone: { icon: Globe2, label: tr ? "Herkes yanıtlayabilir" : "Everyone can reply" },
    following: {
      icon: Users,
      label: tr ? "Takip ettiklerim yanıtlayabilir" : "People I follow can reply",
    },
    closed: { icon: MessageCircleOff, label: tr ? "Yanıtlar kapalı" : "Replies off" },
  };
  const { icon: Icon, label } = options[value];
  const question = tr ? "Kim yanıtlayabilir?" : "Who can reply?";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={question + " " + label}
          className="group inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-foreground transition-colors hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-primary"
        >
          <Icon className="size-4 shrink-0 text-primary" />
          <span className="truncate">{label}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={10}
        aria-label={question}
        className="w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border-border bg-card p-1.5 shadow-xl"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => change(next as AudienceValue)}
        >
          {(Object.keys(options) as AudienceValue[]).map((key) => {
            const { icon: Choice, label: text } = options[key];
            return (
              <DropdownMenuRadioItem
                key={key}
                value={key}
                className="min-h-11 cursor-pointer gap-2 rounded-lg text-[13px] data-[state=checked]:bg-primary/15 data-[state=checked]:font-semibold [&>span]:text-primary"
              >
                <Choice
                  className={
                    key === value
                      ? "size-4 shrink-0 text-primary"
                      : "size-4 shrink-0 text-muted-foreground"
                  }
                />
                {text}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function Gallery({ id, thumbnail = false }: { id: string; thumbnail?: boolean }) {
  const { userId, tr } = useSocial();
  const load = useServerFn(loadPostPhotos);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const q = useQuery({
    queryKey: ["post-images", userId, id],
    enabled: near && !!userId,
    queryFn: () => load({ data: { id } }),
    retry: false,
    gcTime: 0,
  });
  if (thumbnail)
    return q.isSuccess && q.data?.[0] ? (
      <img
        src={q.data[0]}
        loading="lazy"
        alt={tr ? "Gönderi fotoğrafı" : "Post photo"}
        className="size-16 shrink-0 rounded-md object-cover"
      />
    ) : q.isError ? null : (
      <div ref={box} className="size-16 shrink-0 rounded-md bg-muted animate-pulse" />
    );
  if (q.isError)
    return (
      <button onClick={() => void q.refetch()}>
        {tr ? "Fotoğrafı tekrar yükle" : "Retry photo"}
      </button>
    );
  if (!q.data) return <div ref={box} className="h-36 rounded-lg bg-muted animate-pulse" />;
  return (
    <div className={q.data.length === 1 ? "" : "grid grid-cols-2 gap-1"}>
      {q.data.map((src, i) => (
        <Dialog key={i}>
          <DialogTrigger className="block w-full">
            <img
              src={src}
              loading="lazy"
              className={
                q.data.length === 1
                  ? "max-h-[32rem] w-full object-contain rounded-xl"
                  : "rounded-lg aspect-square w-full object-cover"
              }
              alt={(tr ? "Gönderi fotoğrafı " : "Post photo ") + (i + 1)}
            />
          </DialogTrigger>
          <DialogContent className="sm:max-w-4xl">
            <DialogTitle className="sr-only">{tr ? "Fotoğraf" : "Photo"}</DialogTitle>
            <img className="max-h-[80dvh] w-full object-contain" src={src} alt="" />
          </DialogContent>
        </Dialog>
      ))}
    </div>
  );
}
function QuotedSpoiler({ body }: { body: string }) {
  const { t } = useLang();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-1.5 grid min-w-0 items-center">
      <p
        aria-hidden={!revealed}
        className={
          "col-start-1 row-start-1 whitespace-pre-wrap leading-5 " +
          (revealed ? "" : "select-none blur-[6px]")
        }
      >
        {body}
      </p>
      {!revealed && (
        <button
          type="button"
          className="relative z-10 col-start-1 row-start-1 justify-self-center cursor-pointer rounded-full border border-border bg-background/90 px-3.5 py-1.5 text-xs font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setRevealed(true)}
        >
          {t("Contains spoilers · Reveal")}
        </button>
      )}
    </div>
  );
}
function Quote({ id, original }: { id: string; original?: Post }) {
  const { userId, tr } = useSocial();
  const load = useServerFn(readText);
  const { prefs } = useLibrary();
  const blocked = useExclusions(userId);
  const [uncovered, uncover] = useState("");
  const isPost = !!original || id.includes("_");
  const q = useQuery({
    queryKey: isPost ? ["text-posts", userId, "quote", id] : ["reviews", "detail", id, userId],
    queryFn: async () =>
      isPost
        ? ((await load({ data: { id, offset: 0 } })).items[0] ?? null)
        : (await import("@/lib/api")).getReview(id),
    enabled: !original && !!userId,
    retry: 1,
  });
  const source = original ?? q.data;
  if (!original && q.isPending)
    return <div role="status" className="h-20 animate-pulse rounded-xl border bg-muted" />;
  const author =
    source &&
    ("author" in source
      ? source.author
      : {
          id: source.userId,
          name: source.authorName,
          username: source.authorUsername,
          photo: source.authorAvatarUrl,
        });
  if (
    !source ||
    !author ||
    blocked.includes(author.id) ||
    prefs.muted.includes(author.id) ||
    prefs.hiddenReviews.includes(id)
  )
    return (
      <div
        data-card-control
        className="rounded-xl border bg-background/50 p-3 text-sm text-muted-foreground"
      >
        {tr ? "Alıntıya erişilemiyor" : "Quote unavailable"}
      </div>
    );
  const review = "filmTitle" in source ? source : null;
  const post = "author" in source ? source : null;
  const revealKey = JSON.stringify([id, post?.body, post?.photoCount, post?.created]);
  const hidden = review?.containsSpoilers || (post?.spoiler && uncovered !== revealKey);
  const created = new Date(review?.createdAt ?? post?.created ?? "");
  const summary = (
    <div className="flex min-w-0 gap-3 p-3 text-sm [overflow-wrap:anywhere]">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5 text-xs">
          <MemberAvatar className="size-6" name={author.name} src={author.photo} />
          <strong className="truncate text-[13px]">
            {author.name} <OfficialMark id={author.id} />
          </strong>
          <span className="truncate text-muted-foreground">@{author.username}</span>
          {!isNaN(created.getTime()) && (
            <time className="ml-auto shrink-0 text-muted-foreground">
              {displayDate(created, tr)}
            </time>
          )}
        </div>
        {review && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2">
            <strong className="font-display">
              <FilmName filmRef={review.filmId} title={review.filmTitle} />
            </strong>
            <Stars value={review.rating} className="text-xs" />
          </div>
        )}
        {review?.containsSpoilers ? (
          <QuotedSpoiler key={id + ":" + review.body} body={review.body} />
        ) : hidden ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="relative z-10 mt-2 rounded-full"
            onClick={(e) => {
              e.stopPropagation();
              uncover(revealKey);
            }}
          >
            {tr ? "Spoilerı göster" : "Reveal spoiler"}
          </Button>
        ) : (
          <p
            className={
              "mt-1.5 whitespace-pre-wrap leading-5 " + (post?.spoiler ? "" : "line-clamp-3")
            }
          >
            {source.body || (tr ? "Fotoğraf" : "Photo")}
          </p>
        )}
        {!hidden && post?.poll && (
          <small className="text-muted-foreground">
            {tr ? "Anket" : "Poll"} · {post.poll.options.length} {tr ? "seçenek" : "options"}
          </small>
        )}
      </div>
      {review ? (
        <Poster
          filmRef={review.filmId}
          src={review.filmPosterUrl}
          title={review.filmTitle}
          glow={false}
          className="w-12 shrink-0 self-start rounded-md"
        />
      ) : !hidden && post?.photo ? (
        <img src={post.photo} className="size-16 rounded-md object-cover" alt="" />
      ) : !hidden && post?.photoCount ? (
        <Gallery thumbnail id={id} />
      ) : null}
    </div>
  );
  const style =
    "block min-w-0 rounded-xl border border-border bg-background/60 transition-colors hover:border-muted-foreground/60 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring";
  if (post?.spoiler)
    return (
      <div data-card-control className={style + " relative isolate"}>
        {summary}
        {id.includes("_") && (
          <Link
            aria-label={tr ? "Gönderiyi aç" : "Open post"}
            className="absolute inset-0 z-[1] rounded-xl"
            to="/feed"
            search={{ tab: "post", post: id }}
          />
        )}
      </div>
    );
  if (review?.containsSpoilers)
    return (
      <div data-card-control className={style + " relative isolate"}>
        {summary}
        <Link
          to="/review/$id"
          params={{ id }}
          className="absolute inset-0 z-[1] rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={(tr ? "İncelemeyi aç" : "Open review") + " · " + review.filmTitle}
        />
      </div>
    );
  if (original && !id.includes("_"))
    return (
      <div data-card-control className={style}>
        {summary}
      </div>
    );
  return isPost ? (
    <Link className={style} to="/feed" search={{ tab: "post", post: id }}>
      {summary}
    </Link>
  ) : (
    <Link className={style} to="/review/$id" params={{ id }}>
      {summary}
    </Link>
  );
}
type Reply = Post["replies"][number];
function EditPost({ post, row, close }: { post: Post; row?: Reply; close?: () => void }) {
  const { tr } = useSocial();
  const writer = useTextWriter(tr);
  const [open, setOpen] = useState(!!close),
    [body, setBody] = useState((row ?? post).body),
    [spoiler, setSpoiler] = useState(!!(row ?? post).spoiler),
    [audience, setAudience] = useState<AudienceValue>(post.audience ?? "everyone");
  const [photos, setPhotos] = useState<(number | string)[]>(() =>
    Array.from({ length: post.photoCount ?? 0 }, (_, i) => i),
  );
  const [processing, setProcessing] = useState(false);
  const [poll, setPoll] = useState(post.poll?.options ?? []);
  const locked = post.poll?.counts.some((n) => n > 0);
  const options = poll.map((x) => x.trim());
  const load = useServerFn(loadPostPhotos);
  const { userId } = useSocial();
  const images = useQuery({
    queryKey: ["post-images", userId, post.id],
    enabled: open && !row && !!post.photoCount,
    queryFn: () => load({ data: { id: post.id } }),
    gcTime: 0,
  });
  function change(v: boolean) {
    if (!v && close) {
      close();
      return;
    }
    if (v) {
      setBody((row ?? post).body);
      setSpoiler(!!(row ?? post).spoiler);
      setAudience(post.audience ?? "everyone");
    }
    setOpen(v);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!writer.isPending) change(v);
      }}
    >
      {!close && (
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost">
            {tr ? "Düzenle" : "Edit"}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        className="max-h-[88dvh] overflow-y-auto"
        aria-describedby={undefined}
        data-card-control
      >
        <DialogTitle>{tr ? "Düzenle" : "Edit"}</DialogTitle>
        <Textarea
          value={body}
          maxLength={row ? 2000 : 500}
          onChange={(e) => setBody(e.target.value)}
        />
        <SpoilerToggle checked={spoiler} disabled={writer.isPending} onChange={setSpoiler} />
        {!row && (
          <fieldset disabled={writer.isPending || processing} className="grid min-w-0 gap-3">
            <div className="flex items-center gap-2">
              {photos.map((v, i) => (
                <button
                  type="button"
                  key={i}
                  className="relative min-w-0"
                  aria-label={(tr ? "Fotoğrafı kaldır " : "Remove photo ") + (i + 1)}
                  onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                >
                  <img
                    className="size-16 rounded-lg object-cover bg-muted"
                    src={typeof v === "number" ? images.data?.[v] : v}
                    alt={String(i + 1)}
                  />
                  <span className="absolute top-0 right-0 rounded-full bg-background/90 size-5">
                    ×
                  </span>
                </button>
              ))}
              {photos.length < 4 && (
                <Photo
                  limit={4 - photos.length}
                  processing={setProcessing}
                  onChange={(src) => setPhotos((old) => [...old, src].slice(0, 4))}
                />
              )}
            </div>
            {images.isError && !images.data && (
              <button type="button" onClick={() => void images.refetch()}>
                {tr ? "Fotoğrafları tekrar yükle" : "Retry photos"}
              </button>
            )}
            {poll.map((v, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  className="flex-1 min-w-0 rounded-xl border bg-background px-3 py-2"
                  aria-label={(tr ? "Seçenek " : "Option ") + (i + 1)}
                  placeholder={(tr ? "Seçenek " : "Option ") + (i + 1)}
                  value={v}
                  disabled={locked}
                  maxLength={60}
                  onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))}
                />
                {!locked && poll.length > 2 && (
                  <button
                    type="button"
                    aria-label={tr ? "Seçeneği kaldır" : "Remove option"}
                    onClick={() => setPoll(poll.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {locked ? (
              <small className="text-muted-foreground">
                {tr
                  ? "Oy verilmiş anketin seçenekleri korunur."
                  : "Options are locked after voting starts."}
              </small>
            ) : (
              <div className="flex gap-3 text-sm">
                <button type="button" onClick={() => setPoll(poll.length ? [] : ["", ""])}>
                  {poll.length ? (tr ? "Anketi kaldır" : "Remove poll") : tr ? "+ Anket" : "+ Poll"}
                </button>
                {!!poll.length && poll.length < 4 && (
                  <button type="button" onClick={() => setPoll([...poll, ""])}>
                    {tr ? "+ Seçenek" : "+ Option"}
                  </button>
                )}
              </div>
            )}
          </fieldset>
        )}
        {!row && <Audience tr={tr} value={audience} change={setAudience} />}
        <Button
          disabled={
            writer.isPending ||
            processing ||
            (!body.trim() && (!!row || !photos.length)) ||
            (!row && !locked && (options.includes("") || new Set(options).size !== options.length))
          }
          onClick={() =>
            writer.mutate(
              row
                ? {
                    action: "editReply",
                    post: post.id,
                    comment: row.id,
                    body: body.trim(),
                    spoiler,
                  }
                : {
                    action: "edit",
                    post: post.id,
                    body: body.trim(),
                    spoiler,
                    audience,
                    photos,
                    poll: locked ? undefined : options.length ? options : null,
                  },
              { onSuccess: () => change(false) },
            )
          }
        >
          {tr ? "Kaydet" : "Save"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
function thread(rows: Reply[]) {
  const byId = new Map(rows.map((r) => [r.id, r])),
    children = new Map<string, Reply[]>(),
    result: { row: Reply; depth: number }[] = [];
  for (const r of byId.values()) {
    const key = r.parent && byId.has(r.parent) ? r.parent : "";
    const group = children.get(key) ?? [];
    group.push(r);
    children.set(key, group);
  }
  function visit(key: string, depth: number) {
    for (const row of children.get(key) ?? []) {
      result.push({ row, depth });
      visit(row.id, depth + 1);
    }
  }
  visit("", 0);
  return result;
}
function Response({ post, row, reply }: { post: Post; row: Reply; reply: () => void }) {
  const { tr, userId } = useSocial();
  const writer = useTextWriter(tr);
  const [shown, setShown] = useState(false);
  const ids = { post: post.id, comment: row.id };
  return (
    <div className="mt-2 space-y-2 rounded-2xl border border-border bg-muted px-3 py-3 text-sm [overflow-wrap:anywhere]">
      <Link
        className="flex gap-2 items-center font-semibold"
        to="/u/$username"
        params={{ username: row.author.username }}
      >
        <MemberAvatar name={row.author.name} src={row.author.photo} />
        {row.author.name} <OfficialMark id={row.author.id} />
      </Link>
      {row.spoiler && !shown ? (
        <button onClick={() => setShown(true)}>
          {tr ? "Spoiler · Göster" : "Spoiler · Reveal"}
        </button>
      ) : (
        <p className="whitespace-pre-wrap">{row.body}</p>
      )}
      <small className="text-muted-foreground">
        {row.created && displayDate(row.created, tr, "time")}
        {row.edited && (tr ? " · düzenlendi" : " · edited")}
      </small>
      {post.canReply !== false && (
        <Button size="sm" variant="ghost" onClick={reply}>
          {tr ? "Yanıtla" : "Reply"}
        </Button>
      )}
      {post.id.includes("_") && (
        <>
          <Button
            variant="ghost"
            size="sm"
            disabled={writer.isPending}
            aria-pressed={row.liked}
            onClick={() => writer.mutate({ ...ids, action: "likeReply", liked: !row.liked })}
          >
            <Heart className={row.liked ? "fill-primary text-primary" : ""} />
            {row.likes}
          </Button>
          <ManageItem
            inline
            author={row.author.id}
            body={row.body}
            target={{ kind: "post", ref: post.id, reply: row.id }}
          />
          {userId !== row.author.id && (
            <Report subject={{ kind: "post", id: post.id, reply: row.id }} />
          )}
          {userId === row.author.id && (
            <>
              <EditPost post={post} row={row} />
              <Button
                variant="ghost"
                size="sm"
                disabled={writer.isPending}
                onClick={() => {
                  if (confirm(tr ? "Yorum silinsin mi?" : "Delete comment?"))
                    writer.mutate({ ...ids, action: "deleteReply" });
                }}
              >
                {tr ? "Sil" : "Delete"}
              </Button>
            </>
          )}
        </>
      )}
    </div>
  );
}
