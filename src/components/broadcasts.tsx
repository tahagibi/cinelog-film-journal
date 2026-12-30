import { ResumeDetails } from "@/components/resume-details";
import { useReadBroadcasts } from "@/hooks/use-read-broadcasts";
import { Link } from "@tanstack/react-router";
import { useLang } from "@/lib/i18n";
import { type Broadcast } from "@/lib/community";
import { OFFICIAL } from "@/lib/official";
import { displayDate } from "@/lib/display-date";
import { OfficialMark } from "./official";

export function NotificationCard({
  body,
  posted,
  unread = false,
}: {
  body: string;
  posted?: string;
  unread?: boolean;
}) {
  const tr = useLang().lang === "tr";
  return (
    <article
      className={
        "min-w-0 rounded-2xl border p-4 [overflow-wrap:anywhere] " +
        (unread ? "border-primary/40 bg-primary/10" : "bg-card")
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link
          className="inline-flex items-center gap-1 font-semibold"
          to="/u/$username"
          params={{ username: "cinelog" }}
        >
          <img className="mr-1 size-7 rounded-full" alt="" src="/favicon.svg" />
          CineLog <OfficialMark id={OFFICIAL} />
        </Link>
        {posted && (
          <time
            dateTime={posted}
            title={displayDate(posted, tr, "stamp")}
            className="text-xs text-muted-foreground"
          >
            {displayDate(posted, tr, "time")}
          </time>
        )}
        {unread && (
          <span
            className="ml-auto size-2 rounded-full bg-primary"
            aria-label={tr ? "Okunmamış" : "Unread"}
          />
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{body}</p>
    </article>
  );
}
export function BroadcastInbox({ items }: { items: Broadcast[] }) {
  const tr = useLang().lang === "tr",
    read = useReadBroadcasts();
  if (!items.length) return null;
  const rows = items.map((item) => (
    <div className="mb-3" key={item.id}>
      <NotificationCard {...item} />
      {item.unread && (
        <button
          type="button"
          disabled={read.isPending}
          className="mt-1 cursor-pointer px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => read.mutate([item.id])}
        >
          {tr ? "Okundu işaretle" : "Mark as read"}
        </button>
      )}
    </div>
  ));
  return (
    <>
      {rows[0]}
      {read.isError && (
        <p role="alert">{tr ? "Okundu bilgisi kaydedilemedi." : "Could not mark as read."}</p>
      )}
      {rows.length > 1 && (
        <ResumeDetails resumeId="broadcasts">
          <summary className="mb-2 cursor-pointer text-sm">
            {tr ? "Önceki CineLog mesajları" : "Earlier CineLog messages"} · {rows.length - 1}
          </summary>
          {rows.slice(1)}
        </ResumeDetails>
      )}
    </>
  );
}
