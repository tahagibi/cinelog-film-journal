import { GroupAvatar } from "./group-avatar";
import type { Room } from "@/lib/social";
import { OfficialMark } from "./official";
import { Check, Loader2, LockKeyhole, Search, Send, X } from "lucide-react";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useChat } from "@/hooks/use-chat";
import { useExclusions } from "@/hooks/use-exclusions";
import { useLang } from "@/lib/i18n";
import { useSearchTerm } from "@/hooks/use-search-term";
import { connections, followingRecipients } from "@/lib/api";
import { changeChat, checkShare } from "@/lib/chat.functions";
import { closeMatch } from "@/lib/journal";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { MemberAvatar } from "./member-avatar";
import { More } from "./journal";

export function SendPost({ target }: { target: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = useLang().lang === "tr" ? "Mesajla gönder" : "Send in a message";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="rounded-full hover:bg-primary/10 hover:text-primary"
          title={label}
          aria-label={label}
        >
          <Send />
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent
          data-card-control
          aria-describedby={undefined}
          className="flex max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-md flex-col gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 sm:rounded-2xl"
        >
          <Recipients target={target} busy={busy} setBusy={setBusy} close={() => setOpen(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

type Recipient = {
  needsChat?: boolean;
  accountId?: string | undefined;
  id: string;
  room: boolean;
  name: string;
  username: string;
  photo: string | null;
  group: boolean;
  groupFaces?: Room["groupFaces"];
  groupPhoto?: Room["groupPhoto"];
};
function Recipients({
  target,
  busy,
  setBusy,
  close,
}: {
  target: string;
  busy: boolean;
  setBusy: (v: boolean) => void;
  close: () => void;
}) {
  const { state, tr, userId, local, moreRooms, loadingRooms, loadRooms } = useChat();
  const [query, setQuery] = useState("");
  const term = useSearchTerm(query.replace(/^@/, ""));
  const [selected, select] = useState<Recipient[]>([]);
  const [note, setNote] = useState("");
  const qc = useQueryClient();
  const write = useServerFn(changeChat);
  const check = useServerFn(checkShare);
  const blocked = useExclusions(userId);
  const followers = useInfiniteQuery({
    queryKey: ["follows", "send", userId, term],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => connections(userId!, "followers", pageParam, term),
    getNextPageParam: (page, pages) => (page.length > 30 ? pages.length : undefined),
    enabled: !!userId && local,
    gcTime: 0,
    retry: 1,
  });
  const following = useInfiniteQuery({
    queryKey: ["follows", "send-following", userId, term],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => followingRecipients(userId!, pageParam, term),
    getNextPageParam: (page, pages) => (page.length > 30 ? pages.length : undefined),
    enabled: !!userId && local,
    gcTime: 0,
    retry: 1,
  });
  const incoming = followers.data?.pages.flatMap((page) => page.slice(0, 30)) ?? [];
  const outgoing = following.data?.pages.flatMap((page) => page.slice(0, 30)) ?? [];
  const allowed = new Set([...incoming, ...outgoing.filter((p) => p.mutual)].map((p) => p.user_id));
  const people = Array.from(
    new Map([...outgoing, ...incoming].map((p) => [p.user_id, p])).values(),
  );
  const rooms = state.data?.rooms ?? [];
  const peers = new Set(rooms.flatMap((r) => (r.peer ? [r.peer.id] : [])));
  const choices: Recipient[] = [
    ...rooms
      .filter(
        (r) => r.state === "active" && !r.restricted && (!r.peer || !blocked.includes(r.peer.id)),
      )
      .map((r) => ({
        id: r.id,
        accountId: r.peer?.id,
        room: true,
        name: r.peer?.name || r.name,
        username: r.peer?.username || r.name,
        photo: r.peer?.photo ?? null,
        group: r.group,
        groupFaces: r.groupFaces,
        groupPhoto: r.groupPhoto,
      })),
    ...people
      .filter((p) => !blocked.includes(p.user_id) && !peers.has(p.user_id))
      .map((p) => ({
        needsChat: !allowed.has(p.user_id),
        id: p.user_id,
        accountId: p.user_id,
        room: false,
        name: p.display_name,
        username: p.username,
        photo: p.avatar_url,
        group: false,
      })),
  ].filter((r) => !term || closeMatch(r.name + " " + r.username, term));
  const hidden = selected.filter((s) => !choices.some((r) => r.id === s.id));
  const warning = useQuery({
    queryKey: ["share-check", userId, target, selected.map((r) => r.id)],
    queryFn: () =>
      check({
        data: {
          target,
          rooms: selected.filter((r) => r.room).map((r) => r.id),
          users: selected.filter((r) => !r.room).map((r) => r.id),
        },
      }),
    enabled: !!selected.length && local,
    gcTime: 0,
    retry: 1,
  });
  async function send() {
    if (!selected.length || busy || !warning.isSuccess || warning.isFetching) return;
    setBusy(true);
    const failed: Recipient[] = [];
    for (const person of selected) {
      try {
        const room = person.room
          ? person.id
          : await write({
              data: { action: "createRoom", members: [person.id], name: "", group: false },
            });
        await write({ data: { action: "message", room, target, body: note.trim() } });
      } catch {
        failed.push(person);
      }
    }
    void qc.invalidateQueries({ queryKey: ["chat", userId] });
    setBusy(false);
    if (failed.length) {
      select(failed);
      toast.error(
        tr
          ? failed.length + " sohbete gönderilemedi. Yalnızca bunları tekrar deneyebilirsin."
          : "Failed to send to " + failed.length + " chats. Retry those chats.",
      );
    } else {
      toast.success(tr ? "Gönderildi" : "Sent");
      close();
    }
  }
  return (
    <>
      <div className="p-4 pb-3">
        <DialogTitle className="mb-4 text-center font-display text-xl">
          {tr ? "Gönderiyi paylaş" : "Share post"}
        </DialogTitle>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            className="h-10 rounded-full bg-background pl-10"
            aria-label={tr ? "Alıcı ara" : "Find recipients"}
            placeholder={tr ? "Kullanıcı veya grup ara" : "Search people or groups"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={64}
          />
        </div>
      </div>
      <div className="min-h-20 flex-auto overflow-y-auto overscroll-contain px-3 pb-4">
        <div className="grid grid-cols-3 gap-x-1 gap-y-3">
          {choices.map((r) => {
            const active = selected.some((s) => s.id === r.id);
            return (
              <button
                key={r.id}
                type="button"
                disabled={r.needsChat || busy || !local || (!active && selected.length >= 20)}
                aria-pressed={active}
                title={r.name}
                onClick={() =>
                  select(active ? selected.filter((s) => s.id !== r.id) : [...selected, r])
                }
                className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl px-1 py-2 text-xs transition-colors hover:bg-muted disabled:opacity-50"
              >
                <span
                  className={
                    "relative rounded-full p-0.5 ring-2 " +
                    (active ? "ring-primary" : "ring-transparent")
                  }
                >
                  {r.group ? (
                    <GroupAvatar room={r} className="size-14 sm:size-16" />
                  ) : (
                    <MemberAvatar
                      name={r.name}
                      src={r.photo}
                      className="size-14 text-base sm:size-16"
                    />
                  )}
                  {active && (
                    <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate font-medium">
                  {r.username} <OfficialMark id={r.accountId} />
                </span>
                {r.needsChat && <small>{tr ? "Önce sohbet başlat" : "Start a chat first"}</small>}
              </button>
            );
          })}
        </div>
        {moreRooms && (
          <Button variant="outline" disabled={loadingRooms} onClick={loadRooms}>
            {tr ? "Daha fazla sohbet" : "More chats"}
          </Button>
        )}
        {following.hasNextPage && (
          <More
            load={() => void following.fetchNextPage()}
            busy={following.isFetching}
            failed={following.isFetchNextPageError}
          />
        )}
        {followers.hasNextPage && (
          <More
            load={() => void followers.fetchNextPage()}
            busy={followers.isFetching}
            failed={followers.isFetchNextPageError}
          />
        )}
        {!choices.length && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            {state.isPending || followers.isFetching || following.isFetching
              ? tr
                ? "Yükleniyor…"
                : "Loading…"
              : term
                ? tr
                  ? "Uygun alıcı bulunamadı."
                  : "No eligible recipients found."
                : tr
                  ? "Gönderileri aktif sohbetlerine ve takipçilerine gönderebilirsin."
                  : "Send posts to active chats and followers."}
          </p>
        )}
        {(state.isError || followers.isError || following.isError) && (
          <Button
            variant="ghost"
            onClick={() => {
              void state.refetch();
              void followers.refetch();
              void following.refetch();
            }}
          >
            {tr ? "Alıcıları tekrar yükle" : "Retry recipients"}
          </Button>
        )}
      </div>
      {!!selected.length && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="space-y-2 border-t bg-card p-3"
        >
          {!!hidden.length && (
            <div className="flex max-h-16 flex-wrap gap-1 overflow-y-auto">
              {hidden.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs"
                  disabled={busy}
                  onClick={() => select(selected.filter((s) => s.id !== r.id))}
                >
                  <span className="truncate">
                    {r.username} <OfficialMark id={r.accountId} />
                  </span>
                  <X className="size-3 shrink-0" />
                </button>
              ))}
            </div>
          )}
          {warning.data && (
            <p className="flex gap-2 rounded-xl bg-secondary p-3 text-xs" role="status">
              <LockKeyhole className="size-4 shrink-0" />
              {tr
                ? "Bazı alıcılar bu gönderiyi göremeyebilir. Paylaşım erişim izni vermez."
                : "Some recipients may not see this post. Sharing does not grant access."}
            </p>
          )}
          {warning.isError && (
            <Button type="button" variant="ghost" onClick={() => void warning.refetch()}>
              {tr ? "Erişim doğrulanamadı · Tekrar dene" : "Access check failed · Retry"}
            </Button>
          )}
          <div className="flex items-center gap-2">
            <Input
              className="h-11 min-w-0 flex-1 rounded-full bg-background px-4"
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
              aria-label={tr ? "Mesaj yaz" : "Write a message"}
              placeholder={tr ? "Mesaj yaz…" : "Write a message…"}
            />
            <Button
              className="h-11 rounded-full"
              disabled={!warning.isSuccess || warning.isFetching || busy}
            >
              {busy || warning.isFetching ? <Loader2 className="animate-spin" /> : <Send />}
              {tr ? "Gönder" : "Send"}
              {selected.length > 1 ? " (" + selected.length + ")" : ""}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
