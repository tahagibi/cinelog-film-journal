import { PrivacyLink } from "@/components/privacy-link";
import { CineLoading } from "@/components/cine-loading";
import { Textarea } from "./ui/textarea";
import {
  useHistoryPages,
  joinPages,
  useVisibleReceipt,
  useTitleMatches,
  type HistoryKind,
} from "@/hooks/use-chat-history";
import { useSearchTerm } from "@/hooks/use-search-term";
import { useResumePages } from "@/hooks/use-entry-state";
import { useEntryState } from "@/hooks/use-entry-state";
import { Countdown, FilmVote, DeletePoll, EditPoll, PollPosters } from "./poll-tools";
import { useTapMenu } from "@/hooks/use-tap-menu";
import { ChoiceMenu } from "@/components/choice-menu";
import { displayDate } from "@/lib/display-date";
import { OfficialMark } from "./official";
import { FilmName } from "@/components/film-name";
import { SharedMessage } from "./shared-message";
import { useChatStatus } from "@/hooks/use-chat-status";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "./ui/alert-dialog";
import {
  ListVideo,
  Vote,
  Ellipsis,
  Bell,
  UserRound,
  Ban,
  Flag,
  Pin,
  PinOff,
  Eye,
  EyeOff,
  Shield,
  Images,
  LogOut,
  Trash2,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuContent,
  DropdownMenuItem,
} from "./ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Search, Send, Inbox, BellOff, Plus, Mail, Users, ArrowLeft, Check } from "lucide-react";
import { GroupAvatar } from "./group-avatar";
import { PictureInput } from "./picture-input";
import { MemberAvatar } from "./member-avatar";

import { Report } from "@/components/report";
import { closeMatch } from "@/lib/journal";
import { EmojiPicker } from "./emoji-picker";
import { useRef, useLayoutEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { chatPhoto } from "@/lib/chat.functions";
import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useChat } from "@/hooks/use-chat";
import { useDirectory } from "@/hooks/use-directory";
import { votingOpen, pollRules, type Mode, type Room } from "@/lib/social";
import type { FilmLite } from "@/lib/types";
import { FilmPicker, Photo } from "./posts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { ErrorNote } from "./states";
import { SharedWatchlist, WatchlistCard } from "./shared-watchlist";
import { Poster } from "./poster";

export function SendFilm({ film }: { film: FilmLite }) {
  const { state, tr, send, busy, moreRooms, loadingRooms, loadRooms } = useChat();
  const [open, setOpen] = useState(false);
  if (!state.data) return null;
  const rooms = state.data.rooms.filter((r) => r.state === "active");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{tr ? "Sohbete gönder" : "Send to chat"}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto" aria-describedby={undefined}>
        <DialogTitle>
          <FilmName filmRef={film.ref} title={film.title} />
        </DialogTitle>
        {rooms.map((r) => (
          <Button
            variant="outline"
            key={r.id}
            disabled={busy}
            onClick={() => send("message", { room: r.id, film: film.ref }, () => setOpen(false))}
          >
            {r.group && <GroupAvatar room={r} className="size-7" />}
            {r.name}
          </Button>
        ))}
        {moreRooms && (
          <Button variant="outline" disabled={loadingRooms} onClick={loadRooms}>
            {tr ? "Daha fazla sohbet" : "More chats"}
          </Button>
        )}
        {!rooms.length && !moreRooms && (
          <Link onClick={() => setOpen(false)} to="/feed" search={{ tab: "messages" }}>
            {tr ? "Yeni sohbet başlat" : "Start a chat"}
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChatRow({
  room: r,
  tr,
  selected,
  onOpen,
  me,
}: {
  room: Room;
  tr: boolean;
  selected: boolean;
  onOpen: () => void;
  me: string | null;
}) {
  const peer = r.group ? undefined : (r.peer ?? r.members?.find((m) => m.id !== me));
  const last = r.messages.at(-1);
  const preview =
    r.preview ??
    (last
      ? {
          watchlistAdded: last.watchlistAdded,
          pollStart: last.pollStart,
          shared: !!last.shared,
          mine: last.author.id === me,
          sender: last.author.name,
          body: last.body,
          photo: !!last.photo,
          filmRef: last.film?.ref,
          film: last.film?.title,
          created: last.created,
        }
      : null);
  const date = preview?.created ?? r.changed;
  const title = peer?.name || r.name;
  const prefix = preview?.mine
    ? tr
      ? "Sen: "
      : "You: "
    : r.group && preview?.sender
      ? preview.sender + ": "
      : "";
  const text =
    (preview?.watchlistAdded && preview.film ? (
      <>
        {tr ? "Ortak listeye eklendi · " : "Added to watchlist · "}
        <FilmName inline filmRef={preview.filmRef ?? undefined} title={preview.film} />
      </>
    ) : null) ||
    (preview?.pollStart ? (tr ? "Film oylaması başladı" : "Film poll started") : preview?.body) ||
    (preview?.shared ? (tr ? "Gönderi paylaşıldı" : "Shared a post") : null) ||
    (preview?.film ? (
      <FilmName inline filmRef={preview.filmRef ?? undefined} title={preview.film} />
    ) : null) ||
    (preview?.photo
      ? tr
        ? "Fotoğraf"
        : "Photo"
      : r.group && r.state === "request"
        ? tr
          ? "Grup daveti"
          : "Group invitation"
        : tr
          ? "Sohbeti başlat"
          : "Start a conversation");
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-card aria-pressed:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
    >
      {r.group ? (
        <GroupAvatar room={r} />
      ) : (
        <MemberAvatar
          className="size-12 text-sm font-semibold ring-1 ring-border"
          name={title}
          src={peer?.photo ?? null}
        />
      )}
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold">
            {title} <OfficialMark id={peer?.id} />
          </span>
          {r.pinned && (
            <Pin
              className="size-3.5 shrink-0 text-primary"
              aria-label={tr ? "Sabitlendi" : "Pinned"}
            />
          )}
          {r.muted && (
            <BellOff
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-label={tr ? "Sessizde" : "Muted"}
            />
          )}
          {r.unread > 0 && (
            <b className="ml-auto rounded-full bg-primary px-1.5 text-center text-xs leading-5 text-primary-foreground min-w-5">
              {r.unread > 99 ? "99+" : r.unread}
            </b>
          )}
        </span>
        <span className="flex items-baseline gap-2">
          <span
            className={
              "min-w-0 flex-1 truncate text-[13px] " +
              (r.unread ? "font-semibold text-foreground" : "text-muted-foreground")
            }
          >
            {prefix}
            {text}
          </span>
          {date && (
            <time dateTime={date} className="shrink-0 text-xs text-muted-foreground">
              {displayDate(date, tr)}
            </time>
          )}
        </span>
      </span>
    </button>
  );
}

export function Messages({
  initial = "",
  onRoomChange,
}: {
  initial?: string;
  onRoomChange?: (id: string) => void;
}) {
  const chat = useChat();
  const { state, send, reason, tr, local } = chat;
  const [localRoom, choose] = useState(initial);
  const selected = onRoomChange ? initial : localRoom;
  const setSelected = onRoomChange ?? choose;
  const [filter, setFilter] = useEntryState("messages.filter", ""),
    [scope, setScope] = useEntryState<"all" | "unread" | "requests">("inbox.scope", "all");
  const scanning = !!filter.trim() || scope !== "all";
  const { moreRooms, loadingRooms, loadRooms } = chat;
  useEffect(() => {
    if (!scanning || !moreRooms || loadingRooms || state.isError) return;
    const timer = setTimeout(loadRooms, 180);
    return () => clearTimeout(timer);
  }, [scanning, filter, moreRooms, loadingRooms, loadRooms, state.isError]);
  const opened = useRef("");
  useEffect(() => {
    if (!selected) {
      opened.current = "";
      return;
    }
    if (state.data?.rooms.some((r) => r.id === selected)) opened.current = selected;
    else if (!local && opened.current === selected && state.data && !state.isFetching) {
      opened.current = "";
      setSelected("");
    }
  }, [local, state.data, state.isFetching, selected, setSelected]);
  if (state.isError && !state.data)
    return <ErrorNote message={reason} onRetry={() => void state.refetch()} />;
  if (!state.data) return <CineLoading inline />;
  const rooms = state.data.rooms;
  const visible = rooms.filter(
    (r) =>
      (r.restricted
        ? scope === "requests"
        : scope === "all" || (scope === "unread" ? r.unread > 0 : r.state !== "active")) &&
      (!filter.trim() ||
        closeMatch(r.name, filter) ||
        closeMatch(r.preview?.body ?? "", filter) ||
        r.members.some(
          (m) => closeMatch(m.username, filter.replace(/^@/, "")) || closeMatch(m.name, filter),
        )),
  );
  const room = rooms.find((r) => r.id === selected);
  const inThread = local ? !!selected : !!room;
  return (
    <div className="mx-auto grid h-full max-w-[1140px] grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      <div
        className={
          (inThread ? "hidden md:flex " : "flex ") +
          "min-h-0 min-w-0 flex-col gap-3 rounded-3xl border bg-card/50 p-3"
        }
      >
        <h1 className="font-display text-[28px] font-semibold">{tr ? "Mesajlar" : "Messages"}</h1>
        {state.isError && <ErrorNote message={reason} onRetry={() => void state.refetch()} />}
        {!inThread && (
          <div className="flex items-center gap-2">
            <NewChat
              chat={chat}
              onCreated={(id) => {
                setFilter("");
                setScope("all");
                setSelected(id);
              }}
            />
          </div>
        )}
        <div
          data-resume="inbox"
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
        >
          {!!rooms.length && (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  maxLength={100}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  aria-label={tr ? "Sohbetlerde ara" : "Search chats"}
                  placeholder={tr ? "Sohbetlerde ara" : "Search chats"}
                  className="h-11 rounded-full border-border bg-card pl-10 focus-visible:ring-primary/60"
                />
              </div>
              <div
                role="group"
                aria-label={tr ? "Sohbet filtresi" : "Chat filter"}
                className="flex items-center gap-1 rounded-full border border-border bg-card p-1"
              >
                {(["all", "unread", "requests"] as const).map((key, i) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={scope === key}
                    onClick={() => setScope(key)}
                    className="flex min-h-9 flex-auto items-center justify-center gap-1 rounded-full px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-primary/40"
                  >
                    {(tr ? ["Tümü", "Okunmamış", "İstekler"] : ["All", "Unread", "Requests"])[i]}
                    {key === "requests" && rooms.some((r) => r.state === "request") && (
                      <span className="size-1.5 rounded-full bg-primary" />
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
          {!visible.length && !chat.moreRooms && (
            <p className="py-6 text-center text-sm text-muted-foreground" role="status">
              {!rooms.length
                ? tr
                  ? "Yeni bir mesaj gönder veya grup oluştur."
                  : "Send a message or create a group."
                : filter.trim()
                  ? tr
                    ? "Eşleşen sohbet yok."
                    : "No matching chats."
                  : scope === "unread"
                    ? tr
                      ? "Okunmamış mesajın yok."
                      : "No unread messages."
                    : tr
                      ? "Mesaj isteği yok."
                      : "No requests."}
            </p>
          )}
          {(["active", "request", "waiting", "restricted"] as const).map((status, i) => {
            const rows = visible
              .filter((r) => (r.restricted ? "restricted" : r.state) === status)
              .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
            if (!rows.length) return null;
            const Icon =
              status === "restricted"
                ? Shield
                : status === "request"
                  ? Inbox
                  : status === "waiting"
                    ? Send
                    : Mail;
            return (
              <section key={status}>
                <h2 className="flex items-center gap-2 px-2 pt-2 pb-1 text-[13px] font-semibold">
                  <Icon aria-hidden className="size-4 text-primary" />
                  {
                    (tr
                      ? ["Sohbetler", "Mesaj istekleri", "Gönderilen istekler", "Kısıtlananlar"]
                      : ["Conversations", "Message requests", "Sent requests", "Restricted"])[i]
                  }
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-muted-foreground">
                    {rows.length}
                  </span>
                </h2>
                {rows.map((r) => (
                  <ChatRow
                    key={r.id}
                    room={r}
                    tr={tr}
                    me={chat.userId}
                    selected={selected === r.id}
                    onOpen={() => {
                      setSelected(r.id);
                      if (!local && r.unread) send("readRoom", { room: r.id });
                    }}
                  />
                ))}
              </section>
            );
          })}
          {scanning && chat.moreRooms && !state.isError ? (
            <p role="status" className="p-3 text-center text-sm text-muted-foreground">
              {tr ? "Diğer sohbetler aranıyor…" : "Searching remaining chats…"}
            </p>
          ) : (
            chat.moreRooms && (
              <Button
                className="my-2 w-full"
                variant="outline"
                disabled={chat.loadingRooms}
                onClick={chat.loadRooms}
              >
                {chat.loadingRooms
                  ? tr
                    ? "Yükleniyor…"
                    : "Loading…"
                  : tr
                    ? "Daha fazla sohbet"
                    : "More chats"}
              </Button>
            )
          )}
        </div>
      </div>
      {inThread ? (
        <div className="min-h-0 min-w-0">
          {local ? (
            <LiveRoom key={selected} id={selected} back={() => setSelected("")} />
          ) : (
            <Conversation key={room!.id} room={room!} back={() => setSelected("")} />
          )}
        </div>
      ) : (
        <div className="hidden md:flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border bg-card p-6 text-center">
          <Mail className="size-8 text-primary" />
          <p className="font-display text-xl">{tr ? "Mesaj kutun" : "Your inbox"}</p>
          <p className="text-sm text-muted-foreground">
            {tr
              ? "Bir sohbet seç veya yeni bir sohbet başlat."
              : "Select a conversation or start a new one."}
          </p>
        </div>
      )}
    </div>
  );
}

function Invites({ r }: { r: Room }) {
  const { tr, userId, send, busy } = useChat();
  const [value, set] = useState("");
  const { people, results, ready } = useDirectory(userId, value, true);
  const choices = results.filter((person) => !r.members.some((m) => m.id === person.user_id));
  return (
    <div className="mb-4 space-y-2 border-b pb-3">
      <Input
        type="search"
        maxLength={60}
        placeholder={tr ? "Ad veya kullanıcı adı ara" : "Search by name or username"}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      <div className="max-h-[32dvh] space-y-1 overflow-y-auto overscroll-contain">
        {!ready || people.isPending ? (
          <CineLoading compact />
        ) : people.isError ? (
          <Button variant="ghost" onClick={() => void people.refetch()}>
            {tr ? "Tekrar dene" : "Retry"}
          </Button>
        ) : choices.length === 0 && !people.hasNextPage ? (
          <p className="text-sm text-muted-foreground">
            {tr ? "Davet edilecek kişi bulunamadı." : "No matches."}
          </p>
        ) : (
          choices.map((person) => (
            <button
              key={person.user_id}
              type="button"
              disabled={
                busy ||
                r.members.length - (r.invited?.length ?? 0) >= 10 ||
                (r.invited?.length ?? 0) >= 9
              }
              onClick={() =>
                send("invite", { room: r.id, username: person.username }, () => set(""))
              }
              className="flex w-full items-center gap-2 rounded-xl p-2 text-left hover:bg-muted disabled:opacity-50"
            >
              <MemberAvatar name={person.display_name} src={person.avatar_url} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-sm">{person.display_name}</strong>
                <span className="block truncate text-xs text-muted-foreground">
                  @{person.username}
                </span>
              </span>
              <span className="rounded-full bg-primary px-3 py-1 text-xs text-primary-foreground">
                {tr ? "Davet et" : "Invite"}
              </span>
            </button>
          ))
        )}
        {people.hasNextPage && (
          <Button
            variant="ghost"
            disabled={people.isFetching}
            onClick={() => void people.fetchNextPage()}
          >
            {tr ? "Daha fazla göster" : "Load more"}
          </Button>
        )}
      </div>
    </div>
  );
}

function NewChat({
  chat,
  onCreated,
}: {
  chat: ReturnType<typeof useChat>;
  onCreated: (id: string) => void;
}) {
  const { tr, userId, busy, send } = chat;
  const [step, setStep] = useState<"closed" | "choose" | "direct" | "group">("closed");
  const group = step === "group";
  const [members, setMembers] = useState<Record<string, string>>({});
  const ids = Object.keys(members);
  const [name, setName] = useState(""),
    [value, setValue] = useState("");
  const {
    people,
    results,
    ready: searching,
  } = useDirectory(userId, value, group || step === "direct");
  const start = tr ? "Yeni sohbet" : "New chat",
    direct = tr ? "Yeni mesaj" : "New message",
    create = tr ? "Grup oluştur" : "Create group";
  const search = tr ? "Kullanıcı ara" : "Search people",
    title = tr ? "Grup adı" : "Group name";
  function reset(next: "closed" | "choose") {
    setName("");
    setMembers({});
    setValue("");
    setStep(next);
  }
  function open(list: string[]) {
    if (busy) return;
    send("createRoom", { members: list, group, name: group ? name.trim() : "" }, (id) => {
      reset("closed");
      onCreated(id);
    });
  }
  function remove(id: string) {
    setMembers((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)),
    );
  }
  return (
    <Dialog
      open={step !== "closed"}
      onOpenChange={(open) => {
        if (!busy) reset(open ? "choose" : "closed");
      }}
    >
      <DialogTrigger asChild>
        <Button className="flex-1 h-11 rounded-full font-semibold">
          <Plus className="size-5" />
          {start}
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[88dvh] w-[calc(100%-1.5rem)] grid-cols-1 overflow-y-auto rounded-2xl p-5 sm:max-w-md"
      >
        <DialogTitle className="flex items-center gap-2 pr-6">
          {step !== "choose" && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr ? "Geri" : "Back"}
              disabled={busy}
              onClick={() => reset("choose")}
            >
              <ArrowLeft />
            </Button>
          )}
          {step === "choose" ? start : group ? create : direct}
        </DialogTitle>
        {step === "choose" ? (
          <div className="space-y-2">
            {(["direct", "group"] as const).map((mode) => (
              <Button
                variant="outline"
                key={mode}
                className="w-full h-14 justify-start gap-3 text-base"
                onClick={() => setStep(mode)}
              >
                {mode === "direct" ? <Mail /> : <Users />}
                {mode === "direct" ? direct : create}
              </Button>
            ))}
          </div>
        ) : (
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {group && (
              <>
                <Input
                  aria-label={title}
                  placeholder={title}
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  {tr
                    ? "2–9 kişi davet et. Üyeler yalnızca katıldıktan sonraki mesajları görür."
                    : "Invite 2–9 people. Members see only messages sent after joining."}
                </p>
                <div className="flex flex-wrap gap-1">
                  {ids.map((id) => (
                    <Button key={id} size="sm" variant="secondary" onClick={() => remove(id)}>
                      @{members[id]} ×
                    </Button>
                  ))}
                </div>
              </>
            )}
            <Input
              type="search"
              maxLength={60}
              value={value}
              placeholder={search}
              aria-label={search}
              onChange={(e) => setValue(e.target.value)}
            />
            {(group || step === "direct") && (
              <div className="max-h-[32dvh] overflow-y-auto space-y-1" aria-live="polite">
                {!searching || people.isPending ? (
                  <p>{tr ? "Aranıyor…" : "Searching…"}</p>
                ) : people.isError ? (
                  <ErrorNote
                    message={tr ? "Arama başarısız." : "Search failed."}
                    onRetry={() => void people.refetch()}
                  />
                ) : !results.length ? (
                  <p>{tr ? "Kullanıcı bulunamadı." : "No people found."}</p>
                ) : (
                  results.map((p) => (
                    <Button
                      variant="ghost"
                      className="w-full justify-start h-14"
                      key={p.user_id}
                      aria-pressed={group ? !!members[p.user_id] : undefined}
                      disabled={group && ids.length >= 9 && !members[p.user_id]}
                      onClick={() => {
                        if (!group) return open([p.user_id]);
                        if (members[p.user_id]) return remove(p.user_id);
                        setMembers({ ...members, [p.user_id]: p.username });
                        setValue("");
                      }}
                    >
                      <MemberAvatar name={p.display_name} src={p.avatar_url} />
                      <span className="min-w-0 text-left">
                        <span className="block truncate">
                          {p.display_name} <OfficialMark id={p.user_id} />
                        </span>
                        <span className="block text-xs text-muted-foreground truncate">
                          @{p.username}
                        </span>
                      </span>
                      {members[p.user_id] && <Check className="ml-auto" />}
                    </Button>
                  ))
                )}
                {people.hasNextPage && (
                  <Button
                    variant="ghost"
                    disabled={people.isFetching}
                    onClick={() => void people.fetchNextPage()}
                  >
                    {tr ? "Daha fazla göster" : "Load more"}
                  </Button>
                )}
              </div>
            )}
            {group && (
              <Button
                className="w-full h-11"
                disabled={ids.length < 2 || !name.trim()}
                onClick={() => open(ids)}
              >
                {create} · {ids.length}/9
              </Button>
            )}
          </fieldset>
        )}
      </DialogContent>
    </Dialog>
  );
}

function LiveRoom({ id, back }: { id: string; back: () => void }) {
  const { userId, tr } = useChat();
  const q = useHistoryPages(id, userId, true);
  useResumePages("chat.history." + id, q);
  if (
    q.isError &&
    (!q.data ||
      !(
        q.error instanceof TypeError ||
        !navigator.onLine ||
        /network|failed to fetch|timeout|load failed/i.test(q.error.message)
      ))
  )
    return (
      <>
        {" "}
        <Button onClick={back}>
          <ArrowLeft />
          {tr ? "Geri" : "Back"}
        </Button>
        <ErrorNote
          message={tr ? "Bu sohbet açılamadı." : "Could not open this chat."}
          onRetry={() => void q.refetch()}
        />
      </>
    );
  if (!q.data) return <CineLoading inline />;
  return (
    <Conversation
      room={joinPages(q.data.pages)}
      back={back}
      older={
        q.hasNextPage && !q.isFetching && !q.isFetchNextPageError
          ? () => void q.fetchNextPage({ cancelRefetch: false })
          : undefined
      }
    >
      {q.isError && (
        <ErrorNote
          message={tr ? "Mesajlar güncellenemedi." : "Messages could not be refreshed."}
          onRetry={() => void q.refetch()}
        />
      )}
      {q.hasNextPage && (
        <Button
          className="mx-auto flex"
          variant="ghost"
          disabled={q.isFetching}
          onClick={() => void q.fetchNextPage({ cancelRefetch: false })}
        >
          {q.isFetchingNextPage
            ? tr
              ? "Yükleniyor…"
              : "Loading…"
            : tr
              ? "Önceki mesajlar"
              : "Older messages"}
        </Button>
      )}
    </Conversation>
  );
}
export function ChatImage({ src, tr }: { src: string; tr: boolean }) {
  const [zoom, setZoom] = useState(false);
  const title = tr ? "Fotoğraf" : "Photo";
  return (
    <Dialog onOpenChange={() => setZoom(false)}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="block max-w-full cursor-zoom-in overflow-hidden rounded-xl"
          aria-label={tr ? "Fotoğrafı büyüt" : "Enlarge photo"}
        >
          <img className="max-h-48 object-contain" src={src} alt={title} />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="w-screen max-w-none grid-cols-1 border-none bg-background p-0 pt-12"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="h-[calc(100dvh-3rem)] overflow-auto overscroll-contain">
          <button
            type="button"
            aria-label={zoom ? (tr ? "Küçült" : "Zoom out") : tr ? "Yakınlaştır" : "Zoom in"}
            onClick={() => setZoom(!zoom)}
            className={
              zoom ? "block w-[200%] cursor-zoom-out" : "block h-full w-full cursor-zoom-in"
            }
          >
            <img src={src} alt={title} className={zoom ? "w-full" : "size-full object-contain"} />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
function PrivatePhoto({ room, id }: { room: string; id: string }) {
  const { userId, tr } = useChat();
  const get = useServerFn(chatPhoto);
  const q = useQuery({
    queryKey: ["private-image", userId, room, id],
    queryFn: () => get({ data: { room, message: id } }),
    enabled: !!userId,
    staleTime: 60000,
    gcTime: 0,
    retry: false,
  });
  return q.isSuccess && q.data ? (
    <ChatImage src={q.data} tr={tr} />
  ) : q.isError ? (
    <button onClick={() => void q.refetch()}>{tr ? "Yeniden yükle" : "Retry"}</button>
  ) : (
    <CineLoading compact />
  );
}
function Conversation({
  room: r,
  back,
  children,
  older,
}: {
  older?: (() => void) | undefined;
  room: Room;
  back: () => void;
  children?: React.ReactNode;
}) {
  const { send, busy, tr, userId, local } = useChat();
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const newest = r.messages.at(-1)?.id;
  const first = r.messages[0]?.id;
  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null);
  const lastY = useRef(0);
  const end = r.poll?.phase === "voting" && r.poll.end ? Date.parse(r.poll.end) : 0;
  const [, refreshClock] = useState(0);
  useEffect(() => {
    if (!end) return;
    const refresh = () => refreshClock(Date.now());
    const timer = window.setTimeout(refresh, Math.max(0, end - Date.now()) + 10);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [end]);
  const voting = r.poll && votingOpen(r.poll, Date.now());

  const [search, setSearch] = useEntryState("chat.search." + r.id, ""),
    [kind, setKind] = useEntryState<HistoryKind>("chat.kind." + r.id, "all"),
    [processing, setProcessing] = useState(false);
  const followBottom = useRef(true);
  const [jump, setJump] = useState(false);
  const term = useSearchTerm(search);
  const searching = local && r.state === "active" && (!!search.trim() || kind !== "all");
  const [refs, setRefs] = useState<string[]>([]);
  const aliases = useTitleMatches(refs, term);
  const results = useHistoryPages(
    r.id,
    userId,
    searching && term === search.trim(),
    term,
    kind,
    aliases,
  );
  const listRefs = results.data?.pages[0]?.filmRefs;
  useEffect(() => {
    if (listRefs) setRefs(listRefs);
  }, [listRefs]);
  const found =
    searching && results.data && term === search.trim() ? joinPages(results.data.pages) : null;
  const visible = searching
    ? (found?.messages ?? [])
    : r.messages.filter(
        (m) =>
          (kind === "all" ||
            (kind === "media" && (m.photo || m.film)) ||
            (kind === "films" && m.film) ||
            (kind === "photos" && m.photo)) &&
          (!search.trim() ||
            closeMatch([m.body, m.author.username, m.film?.title].join(" "), search.trim())),
      );

  // Preserve the first existing bubble across prepends, including browsers without scroll anchoring.
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || searching) {
      anchor.current = null;
      return;
    }
    const prev = anchor.current;
    if (prev && el.contains(prev.node)) {
      el.scrollTop += prev.node.getBoundingClientRect().top - prev.top;
    }
    const node = el.querySelector<HTMLElement>('[id^="message-"]');
    anchor.current = node ? { node, top: node.getBoundingClientRect().top } : null;
    lastY.current = el.scrollTop;
  }, [first, searching]);
  function summary(id: string) {
    const entry = r.messages.find((m) => m.id === id) ?? found?.messages.find((m) => m.id === id);
    return (
      entry?.body ||
      (entry?.shared ? (tr ? "Paylaşılan gönderi" : "Shared post") : null) ||
      (entry?.film ? (
        <FilmName inline filmRef={entry.film.ref} title={entry.film.title} />
      ) : null) ||
      (entry?.photo ? (tr ? "Fotoğraf" : "Photo") : tr ? "Mesaj bulunamadı" : "Message unavailable")
    );
  }
  useLayoutEffect(() => {
    const el = log.current;
    if (el && followBottom.current) el.scrollTop = el.scrollHeight;
    else if (el) setJump(true);
  }, [newest]);
  const [body, setBody] = useState(""),
    [photo, setPhoto] = useState(""),
    [reply, setReply] = useState<string | null>(null);
  const [film, setFilm] = useState<FilmLite | null>(null);

  const room = r.id;
  const { label, typing } = useChatStatus(r, local, tr);
  function editBody(value: string) {
    setBody(value);
    typing(!!value.trim());
  }
  const [finding, setFinding] = useEntryState("chat.find." + r.id, false);
  const [report, setReport] = useState(false);
  const [confirming, setConfirming] = useState<
    "block" | "restrict" | "clear" | "leave" | "deleteGroup" | null
  >(null);
  const clearThrough = useRef<string | null>(null);
  const menuTap = useTapMenu();
  const [panel, setPanel] = useEntryState<"members" | "watchlist" | "poll" | null>(
    "chat.panel." + r.id,
    null,
  );
  useVisibleReceipt(
    log,
    r,
    !local || finding || searching || !!panel || !!confirming || report,
    userId,
  );
  const option = (key: "hideSeen" | "pinned" | "restricted") =>
    send("roomOption", { room, key, enabled: !r[key] });
  const confirmations = {
    block: [
      tr ? "Engelle" : "Block",
      tr
        ? "Birebir mesajlar ve yeni davetler durur. Ortak grup mesajları görünür kalır. Engeli Ayarlar → Mesajlar bölümünden kaldırabilirsin."
        : "Direct messages and new invitations stop. Shared groups stay visible. Unblock in Settings → Messages.",
    ],
    restrict: [
      tr ? "Kısıtla" : "Restrict",
      tr
        ? "Sohbet İstekler’e taşınır. Bildirimler durur. Yeni okundu bilgisi paylaşılmaz."
        : "Moves this chat to Requests, silences notifications and stops sharing new read receipts.",
    ],
    clear: [
      tr ? "Geçmişi benden temizle" : "Clear history for me",
      tr
        ? "Şu ana kadarki mesajlar ve ekleri yalnızca senin hesabından kaldırılır. Geri alınamaz. Diğer katılımcıların geçmişi korunur."
        : "This removes the current messages and attachments from your account only. This cannot be undone. Other participants keep their history.",
    ],
    deleteGroup: [
      tr ? "Grubu sil" : "Delete group",
      tr
        ? "Tüm üyeler için mesajlar, fotoğraflar, oylamalar ve grup listesi silinecek. Bu işlem geri alınamaz."
        : "This permanently removes the conversation, photos, polls and group list for everyone.",
    ],
    leave: [
      tr ? "Gruptan ayrıl" : "Leave group",
      tr
        ? "Bu grubun mesajlarına erişimini kaybedeceksin."
        : "You will lose access to the group conversation.",
    ],
  };
  function applyChoice() {
    if (confirming === "block" && peer) send("block", { user: peer.id, enabled: true }, back);
    if (confirming === "restrict")
      send("roomOption", { room, key: "restricted", enabled: true }, back);
    if (confirming === "deleteGroup") send("deleteGroup", { room }, back);
    if (confirming === "leave") send("leave", { room }, back);
    if (confirming === "clear" && clearThrough.current)
      send("clearRoom", { room, through: clearThrough.current }, () => {
        setReply(null);
        setSearch("");
        setKind("all");
        setFinding(false);
      });
  }

  const peer = r.group ? undefined : (r.peer ?? r.members.find((m) => m.id !== userId));
  const title = peer?.name || r.name;
  const portrait = (
    <>
      {r.group ? (
        <GroupAvatar room={r} className="size-10" />
      ) : (
        <MemberAvatar
          name={title}
          src={peer?.photo ?? null}
          className="size-10 text-sm ring-1 ring-border"
        />
      )}
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold">
          {title} <OfficialMark id={peer?.id} />
        </span>
        {label ? (
          <span role="status" className="block truncate text-xs text-foreground">
            <span className="text-primary">●</span> {label}
          </span>
        ) : (
          peer?.username && (
            <span className="block truncate text-xs text-muted-foreground">@{peer.username}</span>
          )
        )}
      </span>
    </>
  );
  const identity = "flex min-w-0 flex-1 items-center gap-2";
  return (
    <section className="relative flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-hidden md:rounded-3xl md:border bg-card p-2 sm:p-4">
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-1 pb-3 pt-1">
        <Button
          aria-label={tr ? "Mesajlara dön" : "Back to messages"}
          variant="ghost"
          size="icon"
          className="size-9 shrink-0 rounded-full"
          onClick={back}
        >
          <ArrowLeft />
        </Button>
        {peer?.username ? (
          <Link className={identity} to="/u/$username" params={{ username: peer.username }}>
            {portrait}
          </Link>
        ) : r.group && r.state === "active" ? (
          <button
            type="button"
            className={identity + " text-left"}
            onClick={() => setPanel("members")}
          >
            {portrait}
          </button>
        ) : (
          <div className={identity}>{portrait}</div>
        )}
        <DropdownMenu {...menuTap.root}>
          <DropdownMenuTrigger {...menuTap.trigger} asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 shrink-0 rounded-full"
              aria-label={tr ? "Sohbet seçenekleri" : "Chat options"}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            collisionPadding={12}
            className="w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border-border bg-card p-1.5 shadow-xl [&_[role=menuitem]]:min-h-10 [&_[role=menuitem]]:cursor-pointer [&_[role=menuitem]]:gap-3 [&_[role=menuitem]]:rounded-xl"
          >
            {peer?.username && (
              <DropdownMenuItem asChild>
                <Link to="/u/$username" params={{ username: peer.username }}>
                  <UserRound />
                  {tr ? "Profili gör" : "View profile"}
                </Link>
              </DropdownMenuItem>
            )}
            {r.state === "active" && (
              <DropdownMenuItem
                onSelect={() => {
                  setFinding(!finding);
                  setSearch("");
                  setKind("all");
                }}
              >
                <Search />
                {finding
                  ? tr
                    ? "Aramayı kapat"
                    : "Close search"
                  : tr
                    ? "Sohbette ara"
                    : "Search chat"}
              </DropdownMenuItem>
            )}
            {r.state === "active" && (
              <DropdownMenuItem
                onSelect={() => {
                  setFinding(true);
                  setKind("media");
                  setSearch("");
                }}
              >
                <Images />
                {tr ? "Paylaşılan fotoğraf ve filmler" : "Shared photos and films"}
              </DropdownMenuItem>
            )}
            {r.group && r.state === "active" && (
              <>
                <DropdownMenuItem onSelect={() => setPanel("poll")}>
                  <Vote className="text-destructive" />
                  {tr ? "Film oylaması" : "Film poll"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setPanel("watchlist")}>
                  <ListVideo />
                  {tr ? "Ortak izleme listesi" : "Group watchlist"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setPanel("members")}>
                  <Users />
                  {tr ? "Grup bilgileri" : "Group info"}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            {local && !r.restricted && (
              <DropdownMenuItem disabled={busy} onSelect={() => option("pinned")}>
                {r.pinned ? <PinOff /> : <Pin />}
                {r.pinned
                  ? tr
                    ? "Sabitlemeyi kaldır"
                    : "Unpin chat"
                  : tr
                    ? "Sohbeti sabitle"
                    : "Pin chat"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              disabled={busy}
              onSelect={() => send("muteRoom", { room, muted: !r.muted })}
            >
              {r.muted ? <Bell /> : <BellOff />}
              {r.muted ? (tr ? "Sesi aç" : "Unmute") : tr ? "Sessize al" : "Mute"}
            </DropdownMenuItem>
            {local && peer && r.state === "active" && !r.restricted && (
              <>
                <DropdownMenuItem disabled={busy} onSelect={() => option("hideSeen")}>
                  {r.hideSeen ? <Eye /> : <EyeOff />}
                  {r.hideSeen
                    ? tr
                      ? "Okundu bilgisini aç"
                      : "Enable read receipts"
                    : tr
                      ? "Okundu bilgisini kapat"
                      : "Disable read receipts"}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            {local && peer && r.state === "active" && (
              <DropdownMenuItem
                disabled={busy}
                onSelect={() => (r.restricted ? option("restricted") : setConfirming("restrict"))}
              >
                <Shield />
                {r.restricted
                  ? tr
                    ? "Kısıtlamayı kaldır"
                    : "Unrestrict"
                  : tr
                    ? "Kısıtla"
                    : "Restrict"}
              </DropdownMenuItem>
            )}
            {peer && (
              <>
                <DropdownMenuItem onSelect={() => setReport(true)}>
                  <Flag />
                  {tr ? "Şikâyet et" : "Report"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  disabled={busy}
                  onSelect={() => setConfirming("block")}
                >
                  <Ban />
                  {tr ? "Engelle" : "Block"}
                </DropdownMenuItem>
              </>
            )}
            {local && r.state === "active" && newest && (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                disabled={busy}
                onSelect={() => {
                  clearThrough.current = newest;
                  setConfirming("clear");
                }}
              >
                <Trash2 />
                {tr ? "Geçmişi benden temizle" : "Clear history for me"}
              </DropdownMenuItem>
            )}
            {r.group && r.state === "active" && r.admin === userId && (
              <DropdownMenuItem
                disabled={busy}
                className="text-destructive focus:text-destructive"
                onSelect={() => setConfirming("deleteGroup")}
              >
                <Trash2 />
                {tr ? "Grubu sil" : "Delete group"}
              </DropdownMenuItem>
            )}
            {r.group && r.state === "active" && (
              <DropdownMenuItem
                disabled={busy}
                className="text-destructive focus:text-destructive"
                onSelect={() => setConfirming("leave")}
              >
                <LogOut />
                {tr ? "Gruptan ayrıl" : "Leave group"}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {peer && report && (
          <Report
            subject={{ kind: "profile", id: peer.id }}
            control={{ open: report, change: setReport }}
          />
        )}
        <AlertDialog
          open={!!confirming}
          onOpenChange={(open) => {
            if (!open) setConfirming(null);
          }}
        >
          {confirming && (
            <AlertDialogContent className="max-w-[min(26rem,92vw)] rounded-2xl bg-card">
              <AlertDialogTitle className="break-words">
                {title} · {confirmations[confirming][0]}
              </AlertDialogTitle>
              <AlertDialogDescription>{confirmations[confirming][1]}</AlertDialogDescription>
              <AlertDialogFooter>
                <AlertDialogCancel>{tr ? "İptal" : "Cancel"}</AlertDialogCancel>
                <AlertDialogAction disabled={busy} onClick={applyChoice}>
                  {confirmations[confirming][0]}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>
      </div>
      {r.restricted && (
        <p className="text-xs text-muted-foreground">
          {tr
            ? "Kısıtlandı · Bildirimler ve okundu bilgisi kapalı."
            : "Restricted · Notifications and read receipts are off."}
        </p>
      )}
      {r.state === "waiting" && (
        <p className="text-sm text-muted-foreground">
          {tr
            ? r.messages.length
              ? "İstek gönderildi. Yanıt için kabul edilmesini bekle."
              : "İstek kabul edilene kadar yalnızca bir metin gönderebilirsin."
            : r.messages.length
              ? "Request sent. Waiting for acceptance."
              : "Send one text message before acceptance."}
        </p>
      )}
      {r.group && r.state === "request" && (
        <p>
          @{r.members[0]?.username} <OfficialMark id={r.members[0]?.id} />{" "}
          {tr ? "seni bu gruba davet etti." : "invited you to this group."}
        </p>
      )}
      {r.state === "request" && (
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => send("answerRoom", { room, accept: true })}>
            {tr ? "Kabul et" : "Accept"}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => send("answerRoom", { room, accept: false }, back)}
          >
            {tr ? "Reddet" : "Decline"}
          </Button>
        </div>
      )}
      {r.group && r.state === "active" && (
        <>
          <Dialog
            open={panel !== null}
            onOpenChange={(v) => {
              if (!v) setPanel(null);
            }}
          >
            <DialogContent
              aria-describedby={undefined}
              data-resume="chat-tools"
              className="max-h-[82dvh] w-[calc(100%-1.5rem)] grid-cols-1 overflow-y-auto overscroll-contain rounded-3xl bg-card p-5"
            >
              <DialogTitle className="pr-6 font-display text-xl">
                {panel === "members"
                  ? (tr ? "Grup üyeleri" : "Group members") +
                    " · " +
                    (r.members.length - (r.invited?.length ?? 0)) +
                    "/10"
                  : panel === "watchlist"
                    ? tr
                      ? "Ortak izleme listesi"
                      : "Group watchlist"
                    : tr
                      ? "Bu akşam ne izleyelim?"
                      : "What shall we watch?"}
              </DialogTitle>
              {panel === "members" ? (
                <div>
                  <div className="mb-4 rounded-2xl border bg-background/60 p-4">
                    {(!r.groupPhoto || !local || r.admin !== userId) && (
                      <GroupAvatar room={r} className="mb-2 size-20 text-xl" />
                    )}
                    {local && r.admin === userId && (
                      <fieldset disabled={busy} className="min-w-0">
                        <PictureInput
                          group
                          name={r.name}
                          value={r.groupPhoto ?? null}
                          change={(photo) => send("groupPhoto", { room, photo: photo || null })}
                        />
                      </fieldset>
                    )}
                    {!r.groupPhoto && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {tr
                          ? "Grup fotoğrafı eklenene kadar üyelerin profil resimleri görünür."
                          : "Member portraits appear until a group photo is added."}
                      </p>
                    )}
                  </div>
                  {r.admin === userId && <Invites r={r} />}
                  {r.members.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center gap-2 py-1">
                      <span className="mr-auto break-all">
                        @{m.username} <OfficialMark id={m.id} />
                      </span>
                      {r.invited?.includes(m.id) && (
                        <small>{tr ? "Davet bekliyor" : "Invited"}</small>
                      )}
                      {m.id === r.admin && <small>{tr ? "Yönetici" : "Admin"}</small>}
                      {local &&
                        r.admin === userId &&
                        m.id !== userId &&
                        !r.invited?.includes(m.id) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  tr
                                    ? "Yönetimi @" +
                                        m.username +
                                        " adlı üyeye devretmek istiyor musun? Yönetici yetkilerin sona erecek."
                                    : "Transfer ownership to @" +
                                        m.username +
                                        "? You will lose admin rights.",
                                )
                              )
                                send("transferAdmin", { room, user: m.id });
                            }}
                          >
                            {tr ? "Yönetimi devret" : "Transfer ownership"}
                          </Button>
                        )}
                      {r.admin === userId && m.id !== userId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => send("removeMember", { room, user: m.id })}
                        >
                          {tr ? "Çıkar" : "Remove"}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                panel && <Group room={r} panel={panel} close={() => setPanel(null)} />
              )}
            </DialogContent>
          </Dialog>
          {r.poll && voting && (
            <button
              type="button"
              className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-left text-xs font-medium"
              onClick={() => setPanel("poll")}
            >
              <Vote className="size-4 text-destructive" />
              {tr ? "Film oylaması" : "Film poll"} · {r.poll.options.length} {tr ? "film" : "films"}
              <span className="ml-auto">{tr ? "Aç →" : "View →"}</span>
            </button>
          )}
        </>
      )}
      {!r.messages.length && r.state === "active" && (
        <p className="text-sm text-muted-foreground">
          {tr ? "Henüz mesaj yok. İlk mesajı sen gönder." : "No messages yet. Send the first one."}
        </p>
      )}
      {r.state === "active" && finding && (
        <div className="flex gap-2">
          <Input
            type="search"
            className="min-w-0"
            maxLength={160}
            placeholder={tr ? "Tüm mesajlarda ara" : "Search all messages"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ChoiceMenu
            aria-label={tr ? "İçerik türü" : "Type"}

            value={kind}
            onValueChange={(choice) => setKind(choice as HistoryKind)}
          >
            <option value="all">{tr ? "Tümü" : "All"}</option>
            <option value="media">{tr ? "Medya" : "Media"}</option>
            <option value="films">{tr ? "Filmler" : "Films"}</option>
            <option value="photos">{tr ? "Fotoğraflar" : "Photos"}</option>
          </ChoiceMenu>
        </div>
      )}
      {searching && results.isError && (
        <ErrorNote
          message={tr ? "Arama tamamlanamadı." : "Search failed."}
          onRetry={() => void results.refetch()}
        />
      )}
      {searching && !found && !results.isError && <CineLoading compact />}
      {(!searching || found) && !visible.length && !!r.messages.length && (
        <p className="text-xs text-muted-foreground">
          {tr ? "Eşleşen mesaj yok." : "No matching messages."}
        </p>
      )}
      <div
        data-resume="messages"
        ref={log}
        role="log"
        aria-label={tr ? "Sohbet geçmişi" : "Chat history"}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (anchor.current) anchor.current.top = anchor.current.node.getBoundingClientRect().top;
          if (!searching && el.scrollTop < lastY.current && el.scrollTop < 180) older?.();
          lastY.current = el.scrollTop;
          followBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
          if (followBottom.current) setJump(false);
        }}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 py-3 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent]"
      >
        {searching
          ? results.hasNextPage && (
              <Button
                variant="outline"
                disabled={results.isFetching}
                onClick={() => void results.fetchNextPage()}
              >
                {tr ? "Önceki sonuçlar" : "Earlier results"}
              </Button>
            )
          : children}
        {visible.map((m) =>
          m.watchlistAdded && m.film ? (
            <WatchlistCard
              key={m.id}
              message={m}
              film={m.film}
              tr={tr}
              open={() => setPanel("watchlist")}
            />
          ) : m.pollStart ? (
            <div
              key={m.id}
              id={"message-" + m.id}
              className="mx-auto w-full max-w-xs rounded-2xl border bg-background/60 p-3 text-sm"
            >
              <div className="flex items-center gap-2">
                <Vote className="size-5 shrink-0 text-destructive" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {voting && r.poll?.id === m.pollStart.id
                      ? tr
                        ? "Film oylaması başladı"
                        : "Film poll started"
                      : tr
                        ? "Film oylaması sona erdi"
                        : "Film poll ended"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    @{m.author.username} · {m.pollStart.count} {tr ? "film" : "films"} ·{" "}
                    {displayDate(m.created, tr, "time")}
                  </p>
                </div>
              </div>
              <PollPosters
                resumeId={"poll-" + m.pollStart.id}
                tr={tr}
                active={
                  voting && r.poll?.id === m.pollStart.id
                    ? { p: r.poll, room, send, busy }
                    : undefined
                }
                films={r.poll?.id === m.pollStart.id ? r.poll.options : (m.pollStart.films ?? [])}
              />
              <div className="mt-2 flex justify-center">
                {r.poll?.id !== m.pollStart.id && m.author.id === userId && (
                  <DeletePoll room={room} id={m.pollStart.id} />
                )}
                {!voting && r.poll?.id === m.pollStart.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setPanel("poll")}
                  >
                    {tr ? "Sonuçlar" : "Results"}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div
              key={m.id}
              id={"message-" + m.id}
              className={
                "flex items-end gap-2 " + (m.author.id === userId ? "flex-row-reverse" : "flex-row")
              }
            >
              <MemberAvatar
                name={m.author.name || m.author.username}
                src={
                  found?.portraits?.[m.author.id] ??
                  r.portraits?.[m.author.id] ??
                  m.author.photo ??
                  null
                }
                className="size-7 text-xs ring-1 ring-border"
              />
              <div
                className={
                  "flex min-w-0 max-w-[80%] flex-col gap-1 " +
                  (m.author.id === userId ? "items-end" : "items-start")
                }
              >
                {r.group && m.author.id !== userId && (
                  <small className="text-muted-foreground">
                    @{m.author.username} <OfficialMark id={m.author.id} />
                  </small>
                )}
                <div
                  className={
                    "max-w-full rounded-2xl px-3 py-2 text-sm [overflow-wrap:anywhere] " +
                    (m.shared
                      ? "bg-transparent p-0"
                      : m.author.id === userId
                        ? "rounded-br-sm bg-primary text-primary-foreground"
                        : "rounded-bl-sm bg-muted")
                  }
                >
                  {m.reply && (
                    <blockquote className="line-clamp-2 border-l pl-2 text-muted-foreground">
                      <button
                        className="text-left"
                        onClick={() =>
                          document
                            .getElementById("message-" + m.reply)
                            ?.scrollIntoView({ block: "nearest" })
                        }
                      >
                        {summary(m.reply)}
                      </button>
                    </blockquote>
                  )}
                  {m.shared && <SharedMessage item={m.shared} tr={tr} />}
                  {m.body && (
                    <p className={"whitespace-pre-wrap " + (m.shared ? "mt-2" : "")}>{m.body}</p>
                  )}
                  {m.photo &&
                    r.state === "active" &&
                    (local ? (
                      <PrivatePhoto id={m.id} room={room} />
                    ) : (
                      <ChatImage src={m.photo} tr={tr} />
                    ))}
                  {m.film && (
                    <Link
                      className="flex items-center gap-2"
                      to="/film/$ref"
                      params={{ ref: m.film.ref }}
                    >
                      <Poster
                        filmRef={m.film.ref}
                        className="w-12"
                        src={m.film.posterUrl}
                        title={m.film.title}
                      />
                      <FilmName filmRef={m.film.ref} title={m.film.title} />
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  {m.reactions.join(" ")}
                  <time dateTime={m.created} title={displayDate(m.created, tr, "full")}>
                    {new Date(m.created).toLocaleTimeString(tr ? "tr" : "en", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  {m.seen
                    ? tr
                      ? " · Görüldü"
                      : " · Seen"
                    : local && m.author.id === userId
                      ? m.delivered
                        ? tr
                          ? " · Teslim edildi"
                          : " · Delivered"
                        : tr
                          ? " · Gönderildi"
                          : " · Sent"
                      : null}
                  {(local || r.state === "active") && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          className="grid size-6 place-items-center rounded-full hover:bg-muted"
                          aria-label={tr ? "Mesaj seçenekleri" : "Message options"}
                        >
                          <Ellipsis size={15} />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-fit rounded-xl p-3 text-sm">
                        {local && m.author.id !== userId && (
                          <Report subject={{ kind: "message", room, id: m.id }} />
                        )}
                        {local && m.author.id === userId && (
                          <button
                            className="mt-1 block text-xs text-muted-foreground hover:underline"
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  tr
                                    ? "Mesaj herkesten silinsin mi?"
                                    : "Delete message for everyone?",
                                )
                              )
                                send("deleteMessage", { room, message: m.id });
                            }}
                          >
                            {tr ? "Sil" : "Delete"}
                          </button>
                        )}
                        {r.state === "active" && (
                          <div className="mt-2 flex flex-wrap gap-3">
                            <button
                              className="cursor-pointer"
                              onClick={() => {
                                setReply(m.id);
                                input.current?.focus();
                              }}
                            >
                              ↳ {tr ? "Yanıt" : "Reply"}
                            </button>
                            {["❤️", "😂", "👍"].map((emoji) => (
                              <button
                                key={emoji}
                                onClick={() => send("react", { room, message: m.id, emoji })}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              </div>
            </div>
          ),
        )}
      </div>
      {jump && (
        <Button
          size="sm"
          variant="outline"
          className="absolute bottom-20 left-1/2 z-10 -translate-x-1/2 rounded-full bg-card shadow-lg"
          onClick={() => {
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
            setJump(false);
            followBottom.current = true;
          }}
        >
          {tr ? "↓ Son mesaja git" : "↓ Latest message"}
        </Button>
      )}
      {(r.state === "active" || (r.state === "waiting" && !r.messages.length)) && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && !processing && (body.trim() || film || photo))
              send(
                "message",
                { room, body: body.trim(), film: film?.ref ?? null, photo: photo || null, reply },
                () => {
                  typing(false);
                  setBody("");
                  followBottom.current = true;
                  setSearch("");
                  setKind("all");
                  setPhoto("");
                  setFilm(null);
                  setReply(null);
                },
              );
          }}
        >
          <PrivacyLink area="message" />
          {reply && (
            <button type="button" onClick={() => setReply(null)}>
              ↳ {summary(reply)} ×
            </button>
          )}
          {film && (
            <button type="button" onClick={() => setFilm(null)}>
              <FilmName filmRef={film.ref} title={film.title} inline /> ×
            </button>
          )}
          {photo && (
            <button type="button" onClick={() => setPhoto("")}>
              <img src={photo} alt="" className="h-16" />×
            </button>
          )}
          <div className="flex items-center gap-1 rounded-2xl border bg-background p-1.5 focus-within:border-primary/60">
            <EmojiPicker editor={input} body={body} max={2000} change={editBody} disabled={busy} />
            <Textarea
              rows={1}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              className="min-h-9 max-h-[24dvh] min-w-0 flex-1 border-0 px-1 py-1.5 shadow-none focus-visible:ring-0"
              ref={input}
              disabled={busy}
              placeholder={tr ? "Mesaj yaz" : "Message"}
              value={body}
              maxLength={2000}
              onBlur={() => typing(false)}
              onChange={(e) => editBody(e.target.value)}
            />
            {r.state === "active" && (
              <>
                <Photo processing={setProcessing} onChange={setPhoto} />
                {!body.trim() && <FilmPicker pick={setFilm} />}
              </>
            )}
            <Button
              size="icon"
              aria-label={tr ? "Gönder" : "Send"}
              className="shrink-0 rounded-full"
              disabled={processing || busy || (!body.trim() && !photo && !film)}
            >
              <Send />
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

function Group({
  room: r,
  panel,
  close,
}: {
  room: Room;
  panel: "watchlist" | "poll";
  close: () => void;
}) {
  const { send, tr, userId, busy } = useChat();
  const [filter, setFilter] = useEntryState("chat.filter." + r.id, "");
  const [mode, setMode] = useState<Mode>("approval");
  const [duration, setDuration] = useState(60);
  const room = r.id,
    p = r.poll;
  const rules = p && pollRules(p, userId!, Date.now());
  const sum = rules?.approved.reduce((s, o) => s + o.votes, 0) ?? 0;
  const best = Math.max(0, ...(rules?.approved.map((o) => o.votes) ?? []));
  return (
    <div className="space-y-3">
      {panel === "watchlist" ? (
        <div className="space-y-3">
          <FilmPicker pick={(f) => send("groupFilm", { room, ref: f.ref })} />
          {(r.films.length > 0 || filter) && (
            <Input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={tr ? "Ortak listede ara" : "Search group list"}
            />
          )}
          <SharedWatchlist
            films={r.films}
            members={r.members}
            tr={tr}
            filter={filter}
            busy={busy}
            canRemove={(f) => userId === r.admin || f.by === userId}
            remove={(f) => {
              if (
                confirm(
                  tr
                    ? f.title + " ortak listeden kaldırılsın mı?"
                    : "Remove " + f.title + " from the shared list?",
                )
              )
                send("removeGroupFilm", { room, ref: f.ref });
            }}
            toggle={(f) => send("watched", { room, ref: f.ref, watched: !f.watched })}
          />
        </div>
      ) : (
        <div>
          {p && rules && (
            <div className="my-3 space-y-2">
              <p className="text-xs text-muted-foreground">
                {sum} {tr ? "oy" : "votes"}{" "}
                {rules.ended &&
                best > 0 &&
                rules.approved.filter((o) => o.votes === best).length > 1
                  ? tr
                    ? "· Berabere"
                    : "· Tie"
                  : ""}{" "}
                {p.end && !rules.ended && <Countdown end={p.end} tr={tr} />}
              </p>
              {rules.owner && (
                <div className="flex flex-wrap justify-between gap-1">
                  {!rules.ended && <EditPoll room={room} p={p} />}
                  <DeletePoll room={room} id={p.id} done={close} />
                </div>
              )}
              {p.end && <small>{displayDate(p.end, tr, "stamp")}</small>}
              {p.options.map((o) => (
                <div
                  key={o.ref}
                  className="flex flex-wrap items-center gap-2 rounded-lg border p-2"
                >
                  <Poster filmRef={o.ref} className="w-10" title={o.title} src={o.posterUrl} />
                  <span>
                    {rules.ended && best > 0 && o.votes === best ? "🏆 " : ""}
                    <Link to="/film/$ref" params={{ ref: o.ref }}>
                      <FilmName filmRef={o.ref} title={o.title} />
                    </Link>
                  </span>
                  {rules.ended &&
                    best > 0 &&
                    o.votes === best &&
                    !r.films.some((f) => f.ref === o.ref) && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => send("groupFilm", { room, ref: o.ref })}
                      >
                        {tr ? "Ortak listeye ekle" : "Add to group list"}
                      </Button>
                    )}
                  {o.approved ? (
                    <span className="text-xs">
                      {o.votes} ·{" "}
                      {(sum ? o.votes / sum : 0).toLocaleString(tr ? "tr" : "en", {
                        style: "percent",
                      })}
                    </span>
                  ) : (
                    <small>{tr ? "Onay bekliyor" : "Pending"}</small>
                  )}
                  {rules.canVote && o.approved && (
                    <FilmVote p={p} film={o.ref} room={room} tr={tr} send={send} busy={busy} />
                  )}
                  {rules.owner && p.phase === "draft" && (
                    <>
                      {!o.approved && (
                        <Button
                          size="sm"
                          disabled={rules.approved.length >= 10 || busy}
                          onClick={() => send("approveOption", { room, poll: p.id, ref: o.ref })}
                        >
                          {tr ? "Onayla" : "Approve"}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => send("removeOption", { room, poll: p.id, ref: o.ref })}
                      >
                        ×
                      </Button>
                    </>
                  )}
                </div>
              ))}
              {rules.canSuggest &&
                (rules.owner ? (
                  <FilmPicker
                    multi={{
                      max: Math.min(10 - rules.approved.length, 60 - p.options.length),
                      existing: p.options.map((o) => o.ref),
                      busy,
                      save: (refs, done) => send("addPollFilms", { room, poll: p.id, refs }, done),
                    }}
                  />
                ) : (
                  <FilmPicker pick={(f) => send("suggest", { room, poll: p.id, ref: f.ref })} />
                ))}
              {rules.owner && p.phase === "draft" && (
                <div className="flex flex-wrap gap-2">
                  <p className="w-full text-xs text-muted-foreground">
                    {tr ? "Başlatmak için 2–10 film seç." : "Select 2–10 films to start."}
                  </p>
                  <ChoiceMenu
                    aria-label={tr ? "Oylama süresi" : "Poll duration"}

                    value={duration}
                    onValueChange={(choice) => setDuration(+choice)}
                  >
                    {[5, 15, 30, 60, 180, 1440].map((n) => (
                      <option key={n} value={n}>
                        {n} {tr ? "dk" : "min"}
                      </option>
                    ))}
                  </ChoiceMenu>
                  <Button
                    disabled={!rules.canStart || busy}
                    onClick={() => send("startVote", { room, poll: p.id, duration })}
                  >
                    {tr ? "Oylamayı başlat" : "Start vote"} · {rules.approved.length}/10
                  </Button>
                </div>
              )}
            </div>
          )}
          {(!p || rules?.ended) && (
            <div className="mt-2 flex flex-wrap gap-2">
              <ChoiceMenu
                aria-label={tr ? "Öneri modu" : "Suggestion mode"}

                value={mode}
                onValueChange={(choice) => setMode(choice as Mode)}
              >
                <option value="approval">{tr ? "Onaylı" : "Approval"}</option>
                <option value="open">{tr ? "Açık · Üye başına 1" : "Open · One per member"}</option>
                <option value="closed">{tr ? "Kapalı" : "Closed"}</option>
              </ChoiceMenu>
              <Button disabled={busy} onClick={() => send("poll", { room, mode })}>
                {tr ? "Anket oluştur" : "Create poll"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
