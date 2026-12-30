import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { useReadBroadcasts } from "@/hooks/use-read-broadcasts";
import { BroadcastInbox } from "./broadcasts";
import { displayDate } from "@/lib/display-date";
import { DatePicker } from "@/components/date-picker";
import { OfficialMark } from "./official";
import { useOfficialBoard } from "@/hooks/use-board";
import { Bulletins, OfficialAlerts, BadgeNotice } from "./bulletins";
import { useChat } from "@/hooks/use-chat";
import { Help } from "./help";
import { useActivity } from "@/hooks/use-activity";

import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSocial } from "@/hooks/use-social";
import { useLibrary } from "@/hooks/use-library";
import { useMe } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { getReview, mutedNames } from "@/lib/api";
import { events } from "@/lib/social";
import { Button } from "./ui/button";
import { ReviewCard } from "./review-card";
import { Posts } from "./posts";
import { EmptyState, ErrorNote } from "./states";
import { More } from "./journal";

const labels = {
  tr: [
    "Takip etti",
    "Takip isteği gönderdi",
    "İsteğini kabul etti",
    "Gönderini beğendi",
    "Yorum yaptı",
    "Yanıt verdi",
    "Yeniden paylaştı",
    "Alıntıladı",
    "Senden bahsetti",
    "İncelemeni puanladı",
  ],
  en: [
    "Followed you",
    "Requested to follow",
    "Accepted your request",
    "Liked your post",
    "Commented",
    "Replied",
    "Reposted",
    "Quoted",
    "Mentioned you",
    "Rated your review",
  ],
};
export function Notifications() {
  const board = useOfficialBoard();
  const readBroadcasts = useReadBroadcasts();
  const { state, tr, send } = useSocial();
  const local = !state.data;
  const {
    items: activity,
    mark,
    remove,
    offline,
    failed,
    loading,
    result,
  } = useActivity(local && state.isError);
  const [kind, setKind] = useEntryState("inbox.kind", "");
  const [openPost, setOpenPost] = useEntryState("inbox.openPost", "");
  const [date, setDate] = useEntryState("inbox.date", "");
  const [unread, setUnread] = useEntryState("inbox.unread", false);
  const [limit, setLimit] = useEntryState("inbox.limit", 30);
  const items = state.data?.notifications ?? activity;
  const matches = (posted: string, isUnread: boolean) =>
    (!kind || kind === "cinelog") &&
    (!unread || isUnread) &&
    (!date || new Date(posted).toLocaleDateString("sv-SE") === date);
  const broadcasts = board?.broadcasts ?? [];
  const matching = broadcasts.filter((n) => matches(n.posted, n.unread));
  const unreadIds = broadcasts.filter((n) => n.unread).map((n) => n.id);
  const showBadge =
    board?.badgeNotice && matches(board.badgeNotice.posted, board.badgeNotice.unread);
  const official = board?.official?.filter((n) => matches(n.posted, n.unread));
  const visible = items.filter(
    (n) =>
      (!kind || n.kind === kind) &&
      (!unread || !n.read) &&
      (!date || new Date(n.created).toLocaleDateString("sv-SE") === date),
  );

  if (local && !items.length && (loading || result.isPending)) return <CineLoading inline />;
  return (
    <section className="space-y-3">
      <Button
        variant="outline"
        disabled={readBroadcasts.isPending || (!unreadIds.length && !items.some((n) => !n.read))}
        onClick={() => {
          if (unreadIds.length) readBroadcasts.mutate(unreadIds);
          if (items.some((n) => !n.read)) {
            if (local) mark();
            else send("readAll");
          }
        }}
      >
        {tr ? "Tümünü okundu işaretle" : "Mark all read"}
      </Button>
      {local && (
        <p className="text-xs text-muted-foreground">
          {failed
            ? tr
              ? "Arşiv bu cihazda kaydedilemedi."
              : "Could not save this archive."
            : offline
              ? tr
                ? "Cihazlar arası eşitleme başarısız."
                : "Device sync failed."
              : tr
                ? "Geçmiş bu tarayıcıda saklanır. Okundu ve silindi bilgileri hesabınla eşitlenir."
                : "History stays in this browser. Read and dismissed states sync to your account."}
        </p>
      )}
      {local && result.isError && (
        <ErrorNote
          message={tr ? "Yeni bildirimler alınamadı." : "Could not refresh notifications."}
          onRetry={() => void result.refetch()}
        />
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <ChoiceMenu
          aria-label={tr ? "Bildirim türü" : "Type"}

          value={kind}
          onValueChange={(choice) => setKind(choice)}
        >
          <option value="">{tr ? "Tüm türler" : "All types"}</option>
          <option value="cinelog">CineLog</option>
          {events.map((k, i) => (
            <option key={k} value={k}>
              {labels[tr ? "tr" : "en"][i]}
            </option>
          ))}
        </ChoiceMenu>
        <DatePicker
          label={tr ? "Tarih seç" : "Select date"}
          value={date}
          clearable
          onChange={setDate}
        />
        <button
          type="button"
          aria-pressed={unread}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 text-sm aria-pressed:border-primary/50 aria-pressed:bg-primary/10"
          onClick={() => setUnread(!unread)}
        >
          <span
            aria-hidden
            className={"size-2 rounded-full " + (unread ? "bg-primary" : "bg-muted-foreground")}
          />
          {tr ? "Okunmamış" : "Unread"}
        </button>
        {(kind || date || unread) && (
          <button
            onClick={() => {
              setDate("");
              setKind("");
              setUnread(false);
            }}
          >
            {tr ? "Temizle" : "Clear"}
          </button>
        )}
      </div>
      {readBroadcasts.isError && (
        <p role="alert">{tr ? "Okundu bilgisi kaydedilemedi." : "Unable to mark as read."}</p>
      )}
      <BroadcastInbox items={matching} />
      {showBadge && <BadgeNotice />}
      {!!official?.length && <OfficialAlerts items={official} />}
      {!unread && !date && (!kind || kind === "cinelog") && <Bulletins archive />}
      {!visible.length &&
        !showBadge &&
        !matching.length &&
        !official?.length &&
        !(!unread && !date && (!kind || kind === "cinelog") && board?.notices.length) && (
          <EmptyState title={tr ? "Bildirim yok" : "No notifications"} />
        )}
      {visible.slice(0, limit).map((n) => (
        <div
          key={n.id}
          onClick={() => {
            if (local && !n.read) mark(n.id);
          }}
          className={"rounded-xl border p-4 " + (n.read ? "bg-card" : "bg-primary/10")}
        >
          {local && (
            <button
              className="float-right ml-3 text-xs underline"
              onClick={(e) => {
                e.stopPropagation();
                void remove(n.id);
              }}
            >
              {tr ? "Sil" : "Delete"}
            </button>
          )}
          {local && !n.read && (
            <button className="float-right text-xs underline">
              {tr ? "Okundu işaretle" : "Mark read"}
            </button>
          )}
          <Link className="font-semibold" to="/u/$username" params={{ username: n.actor.username }}>
            @{n.actor.username} <OfficialMark id={n.actor.id} />
          </Link>{" "}
          · {labels[tr ? "tr" : "en"][events.indexOf(n.kind)]}
          <time className="ml-2 text-xs text-muted-foreground">
            {displayDate(n.created, tr, "time")}
          </time>
          {n.review && (
            <Link to="/review/$id" params={{ id: n.review }} className="ml-2 underline">
              {tr ? "İnceleme" : "Review"}
            </Link>
          )}
          {n.kind === "request" && (
            <Link to="/profile" className="ml-2 underline">
              {tr ? "İstekler" : "Requests"}
            </Link>
          )}
          {n.post && (
            <details
              open={openPost === n.id}
              onToggle={(e) => {
                if (e.currentTarget.open) setOpenPost(n.id);
                else setOpenPost((v) => (v === n.id ? "" : v));
              }}
            >
              <summary className="cursor-pointer text-sm underline">
                {tr ? "Gönderiyi aç" : "Open post"}
              </summary>
              {openPost === n.id && <Posts filter={{ id: n.post, open: "yes" }} />}
            </details>
          )}
        </div>
      ))}
      {visible.length > limit && (
        <More busy={false} failed={false} load={() => setLimit(limit + 30)} />
      )}
    </section>
  );
}

export function Saved({ pins = false, shared }: { pins?: boolean; shared?: string[] | undefined }) {
  const { userId } = useMe();
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const items = shared ?? (pins ? prefs.pins : prefs.saved);
  const [limit, setLimit] = useEntryState("pins.limit", 10);
  return (
    <section className="max-w-3xl space-y-3">
      {!items.length && <EmptyState title={tr ? "Kaydedilen gönderi yok" : "Nothing saved yet"} />}
      {items.slice(0, limit).map((id, i) => (
        <div key={id}>
          {!shared && (
            <div className="flex items-center justify-end gap-2">
              {pins && i > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const copy = [...items];
                    copy.splice(i, 1);
                    copy.splice(i - 1, 0, id);
                    update({ pins: copy });
                  }}
                >
                  ↑ {tr ? "Yukarı" : "Move up"}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => update({ [pins ? "pins" : "saved"]: items.filter((x) => x !== id) })}
              >
                {tr ? "Kaldır" : "Remove"}
              </Button>
            </div>
          )}
          {id.startsWith("post:") ? (
            <Posts filter={{ id: id.slice(5) }} />
          ) : (
            <StoredReview id={id} me={userId!} />
          )}
        </div>
      ))}
      {items.length > limit && (
        <More busy={false} failed={false} load={() => setLimit(limit + 10)} />
      )}
    </section>
  );
}
function StoredReview({ id, me }: { id: string; me: string }) {
  const { t } = useLang();
  const q = useQuery({ queryKey: ["reviews", "detail", id, me], queryFn: () => getReview(id) });
  return q.data ? (
    <ReviewCard review={q.data} />
  ) : q.isPending ? (
    <CineLoading compact />
  ) : (
    <p>{t("Review unavailable")}</p>
  );
}

export function Preferences({ section }: { section: string }) {
  const { prefs, update } = useLibrary();
  const { state, tr, send, busy } = useSocial();
  const s = state.data?.settings;
  const chat = useChat();
  const options = chat.state.data?.settings;
  const { userId } = useMe();
  const muted = useQuery({
    queryKey: ["profile", "muted", userId, prefs.muted],
    queryFn: () => mutedNames(prefs.muted),
    enabled: !!userId && prefs.muted.length > 0,
  });
  return (
    <section className="space-y-4 text-sm">
      {section === "appearance" && (
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <label className="block">
            <input
              type="checkbox"
              checked={prefs.large}
              onChange={() => update({ large: !prefs.large })}
            />{" "}
            {tr ? "Büyük yazı" : "Large text"}
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={prefs.motion}
              onChange={() => update({ motion: !prefs.motion })}
            />{" "}
            {tr ? "Animasyonları azalt" : "Reduce animations"}
            <small className="block text-muted-foreground">
              {tr
                ? "Geçişleri ve kaydırma efektlerini en aza indirir."
                : "Minimizes transitions and scrolling effects."}
            </small>
          </label>
        </div>
      )}
      {section === "privacy" && (
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <h3>
            {tr ? "Sessize alınan hesaplar" : "Muted accounts"} · {prefs.muted.length}
          </h3>
          {prefs.muted.map((id) => (
            <Button
              key={id}
              variant="outline"
              onClick={() => update({ muted: prefs.muted.filter((x) => x !== id) })}
            >
              {tr ? "Sesi aç" : "Unmute"} ·{" "}
              {muted.data?.[id] ? "@" + muted.data[id] : id.slice(0, 8)}
            </Button>
          ))}
        </div>
      )}
      {(section === "notifications" || section === "messages") && (
        <div className="rounded-xl border bg-card p-5">
          {s ? (
            <fieldset disabled={busy} className="mt-3 space-y-2">
              {section === "notifications" &&
                events.map((type, i) => (
                  <label key={type} className="block">
                    <input
                      type="checkbox"
                      checked={!s.disabled.includes(type)}
                      onChange={() =>
                        send("preference", { key: type, enabled: s.disabled.includes(type) })
                      }
                    />{" "}
                    {labels[tr ? "tr" : "en"][i]}
                  </label>
                ))}
              {section === "messages" &&
                (["requests", "invites", "receipts"] as const).map((k, i) => (
                  <label key={k} className="block">
                    <input
                      type="checkbox"
                      checked={s[k]}
                      onChange={() => send("preference", { key: k, enabled: !s[k] })}
                    />{" "}
                    {
                      (tr
                        ? ["Mesaj istekleri", "Grup davetleri", "Okundu bilgisi"]
                        : ["Message requests", "Group invitations", "Read receipts"])[i]
                    }
                  </label>
                ))}
              {section === "messages" &&
                s.blocked.map((m) => (
                  <Button key={m.id} onClick={() => send("block", { user: m.id, enabled: false })}>
                    @{m.username} · {tr ? "Engeli kaldır" : "Unblock"}
                  </Button>
                ))}
            </fieldset>
          ) : (
            <div className="mt-3 space-y-2">
              <p hidden={section !== "notifications"} className="text-xs text-muted-foreground">
                {tr ? "Bu tarayıcıdaki bildirimler" : "Notifications in this browser"}
              </p>
              {section === "notifications" &&
                events.map(
                  (kind, i) =>
                    [
                      "request",
                      "accepted",
                      "follow",
                      "like",
                      "comment",
                      "reply",
                      "mention",
                      "helpful",
                      "repost",
                      "quote",
                    ].includes(kind) && (
                      <label className="block" key={kind}>
                        <input
                          type="checkbox"
                          checked={!prefs.disabledEvents.includes(kind)}
                          onChange={(e) =>
                            update({
                              disabledEvents: e.target.checked
                                ? prefs.disabledEvents.filter((k) => k !== kind)
                                : [...prefs.disabledEvents, kind],
                            })
                          }
                        />{" "}
                        {labels[tr ? "tr" : "en"][i]}
                      </label>
                    ),
                )}
              {section === "messages" && !options && (
                <div>
                  {chat.state.isError ? (
                    tr ? (
                      "Mesaj ayarları yüklenemedi"
                    ) : (
                      "Message settings unavailable"
                    )
                  ) : (
                    <CineLoading compact />
                  )}
                </div>
              )}
              {section === "messages" && options && (
                <fieldset className="space-y-2 border-t pt-3" disabled={chat.busy}>
                  {(["requests", "invites"] as const).map((k) => (
                    <label key={k} className="block">
                      <input
                        type="checkbox"
                        checked={options[k]}
                        onChange={() => chat.send("preference", { key: k, enabled: !options[k] })}
                      />{" "}
                      {k === "requests"
                        ? tr
                          ? "Takip etmediğim kişilerden mesaj istekleri"
                          : "Requests from people I don’t follow"
                        : tr
                          ? "Grup davetleri"
                          : "Group invitations"}
                    </label>
                  ))}
                  <p className="text-xs text-muted-foreground">
                    {tr
                      ? "Engel birebir sohbetleri ve yeni davetleri durdurur. Gönderi ve bildirimleri gizler. Ortak gruplar görünür, mevcut takipler korunur."
                      : "Blocking stops direct chats and new invitations and hides posts and alerts. Shared groups remain visible and existing follows are kept."}
                  </p>
                  {options.blocked.map((m) => (
                    <Button
                      type="button"
                      key={m.id}
                      variant="outline"
                      onClick={() => chat.send("block", { user: m.id, enabled: false })}
                    >
                      @{m.username} · {tr ? "Engeli kaldır" : "Unblock"}
                    </Button>
                  ))}
                </fieldset>
              )}
            </div>
          )}
        </div>
      )}
      {section === "help" && <Help />}
    </section>
  );
}
