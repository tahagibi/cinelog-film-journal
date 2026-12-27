import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useSocial } from "@/hooks/use-social";
import { useLibrary } from "@/hooks/use-library";
import { useMe } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { getReview } from "@/lib/api";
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
  const { state, reason, tr, send } = useSocial();
  if (!state.data)
    return state.isError ? (
      <ErrorNote message={reason} onRetry={() => void state.refetch()} />
    ) : (
      <p>…</p>
    );
  const items = state.data.notifications;
  return (
    <section className="space-y-3">
      <Button
        variant="outline"
        disabled={!items.some((n) => !n.read)}
        onClick={() => send("readAll")}
      >
        {tr ? "Tümünü okundu işaretle" : "Mark all read"}
      </Button>
      {!items.length && <EmptyState title={tr ? "Bildirim yok" : "No notifications"} />}
      {items.map((n) => (
        <div
          key={n.id}
          className={"rounded-xl border p-4 " + (n.read ? "bg-card" : "bg-primary/10")}
        >
          <Link className="font-semibold" to="/u/$username" params={{ username: n.actor.username }}>
            @{n.actor.username}
          </Link>{" "}
          · {labels[tr ? "tr" : "en"][events.indexOf(n.kind)]}
          <time className="ml-2 text-xs text-muted-foreground">
            {new Date(n.created).toLocaleString(tr ? "tr" : "en")}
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
          {n.post && <Posts filter={{ id: n.post }} />}
        </div>
      ))}
    </section>
  );
}

export function Saved({ pins = false }: { pins?: boolean }) {
  const { userId } = useMe();
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const items = pins ? prefs.pins : prefs.saved;
  const [limit, setLimit] = useState(10);
  return (
    <section className="max-w-3xl space-y-3">
      {!items.length && <EmptyState title={tr ? "Kaydedilen gönderi yok" : "Nothing saved yet"} />}
      {items.slice(0, limit).map((id, i) => (
        <div key={id}>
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
  ) : (
    <p>{t(q.isPending ? "Loading" : "Review unavailable")}</p>
  );
}

export function Preferences() {
  const { prefs, update } = useLibrary();
  const { state, tr, send, busy, reason } = useSocial();
  const s = state.data?.settings;
  return (
    <section className="space-y-4 text-sm">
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
        <h3>
          {tr ? "Sessize alınan hesaplar" : "Muted accounts"} · {prefs.muted.length}
        </h3>
        {prefs.muted.map((id) => (
          <Button
            key={id}
            variant="outline"
            onClick={() => update({ muted: prefs.muted.filter((x) => x !== id) })}
          >
            {tr ? "Sesi aç" : "Unmute"} · {id.slice(0, 8)}
          </Button>
        ))}
      </div>
      <details className="rounded-xl border bg-card p-5">
        <summary className="cursor-pointer">
          {tr
            ? "Bildirimler, mesajlar ve engellenen hesaplar"
            : "Notifications, messages and blocked accounts"}
        </summary>
        {s ? (
          <fieldset disabled={busy} className="mt-3 space-y-2">
            {events.map((type, i) => (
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
            {(["requests", "invites", "receipts"] as const).map((k, i) => (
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
            {s.blocked.map((m) => (
              <Button key={m.id} onClick={() => send("block", { user: m.id, enabled: false })}>
                @{m.username} · {tr ? "Engeli kaldır" : "Unblock"}
              </Button>
            ))}
          </fieldset>
        ) : (
          <p className="mt-2">{state.isError ? reason : "…"}</p>
        )}
      </details>
      <details className="rounded-xl border bg-card p-5">
        <summary>{tr ? "Yardım ve destek" : "Help & support"}</summary>
        <p className="mt-3">
          {tr
            ? "Film eklemek için Keşfet’te ara ve film sayfasından İzledim’i seç. Özel notlar yalnızca sana görünür."
            : "Search Discover and mark a film watched on its page. Only you can read private notes."}
        </p>
        <a
          className="underline"
          href="https://github.com/tahagibi/cinelog-film-journal/issues/new"
          target="_blank"
          rel="noreferrer"
        >
          {tr
            ? "Herkese açık hata bildirimi · Kişisel bilgi paylaşma"
            : "Public bug report · omit personal information"}
        </a>
      </details>
    </section>
  );
}
