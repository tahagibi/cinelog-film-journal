import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useSocial } from "@/hooks/use-social";
import { useSearchTerm } from "@/hooks/use-search-term";
import { searchProfiles } from "@/lib/api";
import { pollRules, type Mode, type Room } from "@/lib/social";
import type { FilmLite } from "@/lib/types";
import { FilmPicker, Photo } from "./posts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { ErrorNote } from "./states";
import { Poster } from "./poster";

export function SendFilm({ film }: { film: FilmLite }) {
  const { state, tr, send, busy } = useSocial();
  const [open, setOpen] = useState(false);
  if (!state.data) return null;
  const rooms = state.data.rooms.filter((r) => r.state === "active");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{tr ? "Sohbete gönder" : "Send to chat"}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{film.title}</DialogTitle>
        {rooms.map((r) => (
          <Button
            variant="outline"
            key={r.id}
            disabled={busy}
            onClick={() => send("message", { room: r.id, film: film.ref }, () => setOpen(false))}
          >
            {r.name}
          </Button>
        ))}
        {!rooms.length && (
          <Link onClick={() => setOpen(false)} to="/feed" search={{ tab: "messages" }}>
            {tr ? "Yeni sohbet başlat" : "Start a chat"}
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Messages() {
  const { state, send, busy, reason, tr, userId } = useSocial();
  const [selected, setSelected] = useState("");
  const [name, setName] = useState(""),
    [value, setValue] = useState("");
  const [group, setGroup] = useState(false),
    [members, setMembers] = useState<Record<string, string>>({});
  const term = useSearchTerm(value);
  const people = useQuery({
    queryKey: ["people", term, userId],
    queryFn: () => searchProfiles(term),
    enabled: !!term,
  });
  if (state.isError) return <ErrorNote message={reason} onRetry={() => void state.refetch()} />;
  if (!state.data) return <p>…</p>;
  const rooms = state.data.rooms;
  const room = rooms.find((r) => r.id === selected);
  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <Button variant="outline" className="w-full" onClick={() => setSelected("")}>
          + {tr ? "Yeni sohbet" : "New conversation"}
        </Button>
        {["active", "waiting", "request"].map((status, i) => (
          <section key={status}>
            <h2 className="mb-1 text-sm text-muted-foreground">
              {
                (tr
                  ? ["Sohbetler", "Gönderilen istekler", "Mesaj istekleri"]
                  : ["Conversations", "Sent requests", "Message requests"])[i]
              }
            </h2>
            {rooms
              .filter((r) => r.state === status)
              .map((r) => (
                <button
                  key={r.id}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-card p-3 text-left hover:bg-accent"
                  onClick={() => {
                    setSelected(r.id);
                    if (r.unread) send("readRoom", { room: r.id });
                  }}
                >
                  <span className="truncate">{r.name}</span>
                  {r.unread > 0 && (
                    <b className="rounded-full bg-primary px-2 text-primary-foreground">
                      {r.unread}
                    </b>
                  )}
                </button>
              ))}
          </section>
        ))}
      </div>
      {room ? (
        <Conversation key={room.id} room={room} />
      ) : (
        <section className="space-y-4 rounded-xl border bg-card p-4">
          <label>
            <input
              type="checkbox"
              checked={group}
              onChange={(e) => {
                setGroup(e.target.checked);
                setMembers({});
              }}
            />{" "}
            {tr ? "Grup sohbeti" : "Group conversation"}
          </label>
          {group && (
            <Input
              value={name}
              maxLength={60}
              placeholder={tr ? "Grup adı" : "Group name"}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          <Input
            type="search"
            maxLength={60}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={tr ? "Kullanıcı ara" : "Search people"}
          />
          <div className="flex flex-wrap gap-2">
            {Object.entries(members).map(([id, label]) => (
              <Button
                key={id}
                variant="secondary"
                onClick={() =>
                  setMembers(Object.fromEntries(Object.entries(members).filter(([k]) => k !== id)))
                }
              >
                {label} ×
              </Button>
            ))}
          </div>
          {term &&
            people.data
              ?.filter((p) => p.user_id !== userId)
              .map((p) => (
                <Button
                  key={p.user_id}
                  variant="ghost"
                  onClick={() => {
                    setMembers({ ...(group ? members : {}), [p.user_id]: p.username });
                    setValue("");
                  }}
                >
                  @{p.username}
                </Button>
              ))}
          <Button
            disabled={
              busy || Object.keys(members).length < (group ? 2 : 1) || (group && !name.trim())
            }
            onClick={() =>
              send(
                "createRoom",
                { members: Object.keys(members), group, name: group ? name.trim() : "" },
                () => {
                  setMembers({});
                  setName("");
                },
              )
            }
          >
            {tr ? "Sohbet başlat" : "Start chat"}
          </Button>
        </section>
      )}
    </div>
  );
}

function Conversation({ room: r }: { room: Room }) {
  const { send, busy, tr, userId } = useSocial();
  const [body, setBody] = useState(""),
    [photo, setPhoto] = useState(""),
    [reply, setReply] = useState<string | null>(null);
  const [film, setFilm] = useState<FilmLite | null>(null);
  const [invite, setInvite] = useState("");
  const room = r.id;
  return (
    <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl">{r.name}</h2>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => send("muteRoom", { room, muted: !r.muted })}
        >
          {r.muted ? (tr ? "Sesi aç" : "Unmute") : tr ? "Sessize al" : "Mute"}
        </Button>
      </div>
      {r.state === "request" && (
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => send("answerRoom", { room, accept: true })}>
            {tr ? "Kabul et" : "Accept"}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => send("answerRoom", { room, accept: false })}
          >
            {tr ? "Reddet" : "Decline"}
          </Button>
        </div>
      )}
      {r.group && r.state === "active" && (
        <>
          <details>
            <summary className="cursor-pointer">
              {tr ? "Üyeler" : "Members"} · {r.members.length}
            </summary>
            {r.admin === userId && (
              <form
                className="my-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (invite.trim())
                    send("invite", { room, username: invite.trim().replace(/^@/, "") }, () =>
                      setInvite(""),
                    );
                }}
              >
                <Input
                  placeholder="@username"
                  value={invite}
                  maxLength={25}
                  onChange={(e) => setInvite(e.target.value)}
                />
                <Button disabled={busy || !invite.trim()}>{tr ? "Davet et" : "Invite"}</Button>
              </form>
            )}
            {r.members.map((m) => (
              <div key={m.id} className="flex justify-between py-1">
                @{m.username}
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
            <Button
              variant="outline"
              onClick={() => {
                if (confirm(tr ? "Gruptan ayrılsın mı?" : "Leave group?")) send("leave", { room });
              }}
            >
              {tr ? "Gruptan ayrıl" : "Leave group"}
            </Button>
          </details>
          <Group room={r} />
        </>
      )}
      <div className="max-h-[48vh] space-y-3 overflow-y-auto">
        {r.messages.map((m) => (
          <div
            key={m.id}
            className={
              "w-fit max-w-[90%] rounded-xl p-3 text-sm [overflow-wrap:anywhere] " +
              (m.author.id === userId ? "ml-auto bg-primary/20" : "bg-muted")
            }
          >
            <small>
              @{m.author.username} ·{" "}
              {new Date(m.created).toLocaleTimeString(tr ? "tr" : "en", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
            {m.reply && (
              <blockquote className="line-clamp-2 border-l pl-2 text-muted-foreground">
                {r.messages.find((x) => x.id === m.reply)?.body}
              </blockquote>
            )}
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.photo && r.state === "active" && (
              <img className="max-h-48 rounded" src={m.photo} alt={tr ? "Fotoğraf" : "Photo"} />
            )}
            {m.film && (
              <Link
                className="flex items-center gap-2"
                to="/film/$ref"
                params={{ ref: m.film.ref }}
              >
                <Poster className="w-12" src={m.film.posterUrl} title={m.film.title} />
                {m.film.title}
              </Link>
            )}
            {r.state === "active" && (
              <div className="mt-2 flex gap-3">
                {m.reactions.join(" ")}
                <button className="cursor-pointer" onClick={() => setReply(m.id)}>
                  ↳ {tr ? "Yanıt" : "Reply"}
                </button>
                {["❤️", "😂", "👍"].map((emoji) => (
                  <button key={emoji} onClick={() => send("react", { room, message: m.id, emoji })}>
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {(r.state === "active" || (r.state === "waiting" && !r.messages.length)) && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim() || film || photo)
              send(
                "message",
                { room, body: body.trim(), film: film?.ref ?? null, photo: photo || null, reply },
                () => {
                  setBody("");
                  setPhoto("");
                  setFilm(null);
                  setReply(null);
                },
              );
          }}
        >
          {reply && (
            <button type="button" onClick={() => setReply(null)}>
              ↳ {r.messages.find((m) => m.id === reply)?.body} ×
            </button>
          )}
          {film && (
            <button type="button" onClick={() => setFilm(null)}>
              {film.title} ×
            </button>
          )}
          {photo && (
            <button type="button" onClick={() => setPhoto("")}>
              <img src={photo} alt="" className="h-16" />×
            </button>
          )}
          <Input
            placeholder={tr ? "Mesaj yaz" : "Message"}
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {r.state === "active" && (
              <>
                <Photo onChange={setPhoto} />
                <FilmPicker pick={setFilm} />
              </>
            )}
            <Button className="ml-auto" disabled={busy || (!body.trim() && !photo && !film)}>
              {tr ? "Gönder" : "Send"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

function Group({ room: r }: { room: Room }) {
  const { send, tr, userId, busy } = useSocial();
  const [mode, setMode] = useState<Mode>("approval");
  const [duration, setDuration] = useState(60);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const room = r.id,
    p = r.poll;
  const rules = p && pollRules(p, userId!, now);
  const sum = rules?.approved.reduce((s, o) => s + o.votes, 0) ?? 0;
  const best = Math.max(0, ...(rules?.approved.map((o) => o.votes) ?? []));
  return (
    <div className="space-y-3">
      <details>
        <summary className="cursor-pointer">
          {tr ? "Ortak izleme listesi" : "Group watchlist"} · {r.films.length}
        </summary>
        <FilmPicker pick={(f) => send("groupFilm", { room, ref: f.ref })} />
        {[false, true].map((watched) => (
          <section key={String(watched)}>
            <h3 className="my-2 text-xs text-muted-foreground">
              {watched ? (tr ? "İzlendi" : "Watched") : tr ? "Sıradakiler" : "Up next"}
            </h3>
            {r.films
              .filter((f) => f.watched === watched)
              .map((f) => (
                <div key={f.ref} className="flex flex-wrap items-center gap-2 py-1">
                  <Link to="/film/$ref" params={{ ref: f.ref }} className="flex items-center gap-2">
                    <Poster className="w-10" title={f.title} src={f.posterUrl} />
                    {f.title} · {f.year}
                  </Link>
                  <small>@{f.by}</small>
                  <Button
                    disabled={busy}
                    variant="ghost"
                    size="sm"
                    onClick={() => send("watched", { room, ref: f.ref, watched: !watched })}
                  >
                    {watched ? "↶" : "✓"}
                  </Button>
                </div>
              ))}
          </section>
        ))}
      </details>
      <details open={!!p && !rules?.ended}>
        <summary className="cursor-pointer font-display text-lg">
          {tr ? "Bu akşam ne izleyelim?" : "What shall we watch?"}
        </summary>
        {p && rules && (
          <div className="my-3 space-y-2">
            {p.end && <small>{new Date(p.end).toLocaleString(tr ? "tr" : "en")}</small>}
            {p.options.map((o) => (
              <div key={o.ref} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                <Poster className="w-10" title={o.title} src={o.posterUrl} />
                <span>
                  {rules.ended && best > 0 && o.votes === best ? "🏆 " : ""}
                  {o.title}
                </span>
                {o.approved ? (
                  <span className="text-xs">
                    {o.votes} · {sum ? Math.round((o.votes / sum) * 100) : 0}%
                  </span>
                ) : (
                  <small>{tr ? "Onay bekliyor" : "Pending"}</small>
                )}
                {rules.canVote && o.approved && (
                  <Button
                    size="sm"
                    disabled={busy}
                    variant={p.choice === o.ref ? "default" : "outline"}
                    onClick={() => send("vote", { room, poll: p.id, ref: o.ref })}
                  >
                    {p.choice === o.ref ? "✓" : tr ? "Oy ver" : "Vote"}
                  </Button>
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
            {rules.canSuggest && (
              <FilmPicker pick={(f) => send("suggest", { room, poll: p.id, ref: f.ref })} />
            )}
            {rules.owner && p.phase === "draft" && (
              <div className="flex flex-wrap gap-2">
                <select
                  className="bg-card"
                  value={duration}
                  onChange={(e) => setDuration(+e.target.value)}
                >
                  {[5, 15, 30, 60, 180, 1440].map((n) => (
                    <option key={n} value={n}>
                      {n} {tr ? "dk" : "min"}
                    </option>
                  ))}
                </select>
                <Button
                  disabled={!rules.canStart || busy}
                  onClick={() => send("startVote", { room, poll: p.id, duration })}
                >
                  {tr ? "Başlat" : "Start"} (2–10)
                </Button>
              </div>
            )}
          </div>
        )}
        {(!p || rules?.ended) && (
          <div className="mt-2 flex flex-wrap gap-2">
            <select
              className="rounded border bg-card p-2"
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
            >
              <option value="approval">{tr ? "Onaylı" : "Approval"}</option>
              <option value="open">{tr ? "Açık · Kişi başına 1" : "Open · One each"}</option>
              <option value="closed">{tr ? "Kapalı" : "Closed"}</option>
            </select>
            <Button disabled={busy} onClick={() => send("poll", { room, mode })}>
              {tr ? "Anket oluştur" : "Create poll"}
            </Button>
          </div>
        )}
      </details>
    </div>
  );
}
