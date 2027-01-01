import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Ellipsis,
  Heart,
  MessageCircle,
  Repeat2,
  Star,
  Trash2,
  UserPlus,
  AtSign,
} from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/hooks/use-me";
import { useEntryState } from "@/hooks/use-entry-state";
import { useLang } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { answerRequest } from "@/lib/api";
import { displayDate } from "@/lib/display-date";
import { inboxComments } from "@/lib/text-posts.functions";
import { commentSource, commentText, notificationGroup } from "@/lib/notification-details";
import { events, type Notification } from "@/lib/social";
import { MemberAvatar } from "./member-avatar";
import { OfficialMark } from "./official";
import { Posts } from "./posts";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "./ui/dropdown-menu";

type Props = {
  items: Notification[];
  local: boolean;
  mark: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  labels: string[];
};
type Preview = ReturnType<typeof commentText>;
const icons = {
  request: UserPlus,
  follow: UserPlus,
  accepted: Check,
  like: Heart,
  comment: MessageCircle,
  reply: MessageCircle,
  repost: Repeat2,
  quote: Repeat2,
  mention: AtSign,
  helpful: Star,
  new_review: Star,
};

export function ActivityList(props: Props) {
  const [open, setOpen] = useEntryState("inbox.openPost", "");
  return (
    <div className="min-w-0">
      {Array.from({ length: Math.ceil(props.items.length / 30) }, (_, i) => (
        <ActivityPage
          key={i}
          {...props}
          start={i * 30}
          open={open}
          toggle={(id) => setOpen((prev) => (prev === id ? "" : id))}
        />
      ))}
    </div>
  );
}
function ActivityPage({
  items,
  start,
  mark,
  local,
  remove,
  labels,
  open,
  toggle,
}: Props & { start: number; open: string; toggle: (id: string) => void }) {
  const tr = useLang().lang === "tr";
  const { userId } = useMe();
  const read = useServerFn(inboxComments);
  const rows = items.slice(start, start + 30);
  const ids = [...new Set(rows.map((n) => n.actor.id))];
  const photos = useQuery({
    queryKey: ["activity", "portraits", userId, ids],
    enabled: !!userId && !!ids.length,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id,username,display_name,avatar_url")
        .in("user_id", ids);
      if (error) throw Error("Profiles unavailable");
      return new Map(data.map((p) => [p.user_id, p]));
    },
    staleTime: 60000,
    gcTime: 60000,
    retry: 1,
  });
  const sources = rows.map(commentSource);
  const text = sources.flatMap((s) => (s?.post ? [{ post: s.post, action: s.action }] : []));
  const review = sources.flatMap((s) => (s?.review ? [s.id] : []));
  const comments = useQuery({
    queryKey: ["activity", "previews", userId, rows.map((n) => n.id)],
    enabled: !!userId && !!(text.length || review.length),
    gcTime: 0,
    staleTime: 15000,
    retry: 1,
    queryFn: async () => {
      const [plain, notes] = await Promise.all([
        text.length ? read({ data: text }).catch(() => null) : null,
        review.length
          ? supabase.from("review_comments").select("id,review_id,user_id,body").in("id", review)
          : null,
      ]);
      const previews = new Map<string, Preview>();
      sources.forEach((s, i) => {
        if (!s) return;
        if (s.post) {
          const snippet = plain?.[s.post + "/" + s.action];
          if (snippet) previews.set(rows[i]!.id, snippet);
        } else {
          const note = notes?.data?.find(
            (c) => c.id === s.id && c.user_id === s.actor && c.review_id === s.review,
          );
          if (note) previews.set(rows[i]!.id, commentText(note.body));
        }
      });
      return previews;
    },
  });
  const groups = tr
    ? ["Bugün", "Dün", "Son 7 gün", "Daha önce"]
    : ["Today", "Yesterday", "Last 7 days", "Earlier"];
  return (
    <>
      {rows.map((n, i) => {
        const actor = photos.data?.get(n.actor.id);
        const username = actor?.username ?? n.actor.username;
        const Icon = icons[n.kind];
        const previous = items[start + i - 1];
        const group = notificationGroup(n.created);
        const snippet = comments.data?.get(n.id);
        const detail = snippet?.spoiler
          ? tr
            ? "Spoiler içeriyor"
            : "Contains spoilers"
          : snippet?.text;
        const contents = (
          <>
            <span className="text-foreground/85">{labels[events.indexOf(n.kind)]}</span>
            {detail && (
              <span className="mt-0.5 line-clamp-3 whitespace-pre-line text-foreground [overflow-wrap:anywhere]">
                {detail}
              </span>
            )}
          </>
        );
        return (
          <div key={n.id}>
            {(!previous || notificationGroup(previous.created) !== group) && (
              <h2 className="pb-2 pt-5 font-display text-lg font-semibold">{groups[group]}</h2>
            )}
            <article
              className={
                "flex min-w-0 items-start gap-3 border-b px-2 py-4 text-sm sm:px-4 " +
                (n.read ? "" : "rounded-xl bg-primary/5")
              }
              onClick={(e) => {
                if ((e.target as Element).closest("[aria-haspopup=menu]")) return;
                if (local && !n.read) void mark(n.id);
              }}
            >
              <Link
                to="/u/$username"
                params={{ username }}
                aria-label={"@" + username}
                className="relative mt-0.5 shrink-0"
              >
                <MemberAvatar
                  className="size-11 text-sm"
                  name={actor?.display_name ?? n.actor.name}
                  src={actor ? actor.avatar_url : n.actor.photo}
                />
                <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
                  <Icon aria-hidden className="size-3" />
                </span>
              </Link>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-1.5">
                  <Link
                    className="max-w-full truncate font-semibold hover:underline"
                    to="/u/$username"
                    params={{ username }}
                  >
                    @{username}
                  </Link>
                  <OfficialMark id={n.actor.id} />
                  <time className="text-xs text-muted-foreground" dateTime={n.created}>
                    {displayDate(n.created, tr, "time")}
                  </time>
                  {!n.read && (
                    <span
                      aria-label={tr ? "Okunmamış" : "Unread"}
                      className="size-1.5 rounded-full bg-primary"
                    />
                  )}
                </div>
                {n.review ? (
                  <Link
                    className="block hover:underline"
                    to="/review/$id"
                    params={{ id: n.review }}
                  >
                    {contents}
                  </Link>
                ) : n.post ? (
                  <button
                    className="block w-full cursor-pointer text-left hover:underline"
                    type="button"
                    aria-expanded={open === n.id}
                    onClick={() => toggle(n.id)}
                  >
                    {contents}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {open === n.id ? (tr ? "Kapat" : "Close") : tr ? "Gönderiyi aç" : "Open post"}
                    </span>
                  </button>
                ) : (
                  <p>{contents}</p>
                )}
                {n.kind === "request" && (
                  <RequestControls item={n} tr={tr} done={() => remove(n.id)} />
                )}
              </div>
              {local && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger
                    aria-label={tr ? "Bildirim seçenekleri" : "Notification options"}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
                  >
                    <Ellipsis className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                    {!n.read && (
                      <DropdownMenuItem onSelect={() => void mark(n.id)}>
                        <Check />
                        {tr ? "Okundu işaretle" : "Mark read"}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => void remove(n.id)}>
                      <Trash2 />
                      {tr ? "Bildirimi sil" : "Delete notification"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </article>
            {open === n.id && n.post && <Posts filter={{ id: n.post, open: "yes" }} />}
          </div>
        );
      })}
    </>
  );
}

function RequestControls({
  item,
  tr,
  done,
}: {
  item: Notification;
  tr: boolean;
  done: () => Promise<void>;
}) {
  const { userId } = useMe();
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (approve: boolean) => {
      if (!userId) throw Error();
      return answerRequest(userId, item.actor.id, approve, item.created);
    },
    onSuccess: async (changed, approve) => {
      if (changed)
        toast.success(
          approve
            ? tr
              ? "Takip isteği kabul edildi"
              : "Request accepted"
            : tr
              ? "Takip isteği reddedildi"
              : "Request declined",
        );
      else toast(tr ? "Bu istek artık beklemede değil." : "This request is no longer pending.");
      await done();
    },
    onError: () =>
      toast.error(
        tr ? "İstek güncellenemedi. Tekrar dene." : "Could not update request. Try again.",
      ),
    onSettled: async () => {
      await Promise.all(
        ["requests", "counts", "suggested", "activity", "social", "follows"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  return (
    <div className="flex flex-wrap gap-2 pt-1.5" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate(true)}>
        {tr ? "Kabul et" : "Accept"}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(false)}
      >
        {tr ? "Reddet" : "Decline"}
      </Button>
    </div>
  );
}
