import { AccountForm } from "./account-actions";
import { CineLoading } from "@/components/cine-loading";
import { ResumeDetails } from "@/components/resume-details";
import { displayDate } from "@/lib/display-date";
import { BadgeContext } from "@/lib/badge-context";
import { useMemo } from "react";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { OfficialMark } from "./official";
import { OFFICIAL } from "@/lib/official";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBoard, useOfficialBoard } from "@/hooks/use-board";
import { Megaphone, X } from "lucide-react";
import { community } from "@/lib/community";
import { useLang } from "@/lib/i18n";
import { SignOutControl } from "./auth-controls";
import { Button } from "./ui/button";
export function MemberGate({ children }: { children: React.ReactNode }) {
  const { data, refetch, isError } = useBoard();
  const tr = useLang().lang === "tr";
  const ids = data?.blocked === false ? data.badgeIds : undefined;
  const badges = useMemo(() => new Set(ids), [ids]);
  if (data && !data.blocked)
    return <BadgeContext.Provider value={badges}>{children}</BadgeContext.Provider>;
  if (!data && !isError) return <CineLoading />;
  if (data?.blocked && data.frozen)
    return (
      <main className="mx-auto max-w-md px-4 pt-20">
        <AccountForm action="resume" />
      </main>
    );
  const lock = data?.blocked ? data.restriction : null;
  return (
    <main className="mx-auto max-w-md space-y-4 px-5 pt-24">
      {lock ? (
        <>
          <h1 className="font-display text-3xl">
            {lock.expires
              ? tr
                ? "Hesabın uzaklaştırıldı"
                : "Account suspended"
              : tr
                ? "Hesabın yasaklandı"
                : "Account banned"}
          </h1>
          <p className="break-words">{lock.reason}</p>
          {lock.expires && (
            <p>
              {tr ? "Bitiş" : "Until"} · {displayDate(lock.expires, tr, "stamp")}
            </p>
          )}
        </>
      ) : (
        <p role="status">{tr ? "Bağlantı kurulamadı." : "Connection failed."}</p>
      )}
      {(isError || lock) && (
        <div className="flex gap-2">
          <Button onClick={() => void refetch()}>{tr ? "Yenile" : "Refresh"}</Button>
          <SignOutControl>
            <Button variant="outline">{tr ? "Çıkış yap" : "Sign out"}</Button>
          </SignOutControl>
        </div>
      )}
    </main>
  );
}
export function Bulletin({
  title,
  body,
  created,
  children,
}: {
  title: string;
  body: string;
  created?: string;
  children?: React.ReactNode;
}) {
  const tr = useLang().lang === "tr";
  return (
    <article className="mb-4 min-w-0 rounded-2xl border border-primary/30 bg-card p-4 [overflow-wrap:anywhere] sm:p-5">
      <div className="flex items-center gap-2 text-xs font-medium">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15">
          <Megaphone className="size-4 text-primary" />
        </span>
        CineLog · {tr ? "Duyuru" : "Announcement"}
        {created && (
          <time className="text-muted-foreground">{displayDate(created, tr, "time")}</time>
        )}
        <div className="ml-auto">{children}</div>
      </div>
      <h3 className="mt-3 font-display text-xl font-semibold">{title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{body}</p>
    </article>
  );
}
export function Bulletins({ archive = false }: { archive?: boolean }) {
  const { data } = useBoard(),
    cache = useQueryClient(),
    tr = useLang().lang === "tr";
  const close = useMutation({
    mutationFn: (id: string) =>
      community("cl_notice", { op: "dismiss", notice_id: id, title_in: "", body_in: "" }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["bulletins"] }),
  });
  if (!data || data.blocked || !data.notices.length) return null;
  const [first, ...rest] = data.notices;
  if (!first || (!archive && first.dismissed)) return null;
  return (
    <>
      <Bulletin {...first}>
        {!archive && (
          <button
            className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-muted"
            aria-label={tr ? "Duyuruyu kapat" : "Dismiss announcement"}
            disabled={close.isPending}
            onClick={() => close.mutate(first.id)}
          >
            <X className="size-4" />
          </button>
        )}
      </Bulletin>
      {close.error && (
        <p role="alert">{tr ? "Kapatılamadı. Tekrar dene." : "Could not dismiss. Retry."}</p>
      )}
      {archive && !!rest.length && (
        <ResumeDetails resumeId="archive">
          <summary className="mb-3 cursor-pointer text-sm">
            {tr ? "Önceki duyurular" : "Earlier announcements"} · {rest.length}
          </summary>
          {rest.map((item) => (
            <Bulletin key={item.id} {...item} />
          ))}
        </ResumeDetails>
      )}
    </>
  );
}
export function BadgeNotice() {
  const notice = useOfficialBoard()?.badgeNotice;
  const cache = useQueryClient(),
    tr = useLang().lang === "tr";
  const grant = notice?.unread ? notice.posted : null;
  useEffect(() => {
    if (!grant) return;
    const timer = setTimeout(() => {
      void community("cl_badge_seen", { grant_time: grant })
        .then(() => cache.invalidateQueries({ queryKey: ["bulletins"] }))
        .catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [grant, cache]);
  if (!notice) return null;
  return (
    <article
      className={
        "rounded-2xl border p-4 text-sm " +
        (notice.unread ? "border-primary/40 bg-primary/10" : "bg-card")
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link
          className="inline-flex items-center gap-1 font-semibold"
          to="/u/$username"
          params={{ username: "cinelog" }}
        >
          <img src="/favicon.svg" className="mr-1 size-7 rounded-full" alt="" />
          CineLog <OfficialMark id={OFFICIAL} />
        </Link>
        <time className="text-xs text-muted-foreground">
          {displayDate(notice.posted, tr, "time")}
        </time>
        {notice.unread && <span className="text-primary">●</span>}
      </div>
      <p className="my-2">
        {tr
          ? "Hesabın doğrulandı! Kırmızı rozetin artık profilinde ve paylaşımlarında görünüyor."
          : "Your account is verified! Your red badge now appears on your profile and posts."}
      </p>
      <Link className="font-medium underline underline-offset-4" to="/profile">
        {tr ? "Profilimi gör" : "View my profile"}
      </Link>
    </article>
  );
}
export function OfficialAlerts({
  items: list,
}: {
  items: { post: string; preview: string; posted: string; unread: boolean }[];
}) {
  const cache = useQueryClient(),
    tr = useLang().lang === "tr";
  const through = list?.find((n) => n.unread)?.posted;
  useEffect(() => {
    if (!through) return;
    const timer = setTimeout(() => {
      void community("cl_read_official", { through_time: through })
        .then(() => cache.invalidateQueries({ queryKey: ["bulletins"] }))
        .catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [through, cache]);
  if (!list?.length) return null;
  const links = list.map((n) => (
    <Link
      key={n.post}
      to="/feed"
      search={{ tab: "post", post: n.post }}
      className="mb-2 block rounded-xl border bg-card p-4 text-sm hover:border-primary"
    >
      <strong>
        CineLog <OfficialMark id={OFFICIAL} />
      </strong>{" "}
      · {displayDate(n.posted, tr, "time")} {n.unread && <span className="text-primary">●</span>}
      <p className="line-clamp-2 break-words">{n.preview}</p>
    </Link>
  ));
  return (
    <>
      {links[0]}
      {list.length > 1 && (
        <ResumeDetails resumeId="official-archive">
          <summary className="mb-2 cursor-pointer text-sm">
            {tr ? "Önceki CineLog bildirimleri" : "Earlier CineLog notices"}
          </summary>
          {links.slice(1)}
        </ResumeDetails>
      )}
    </>
  );
}
