import { OfficialMark } from "./official";
import { FilmName } from "@/components/film-name";
import { Link } from "@tanstack/react-router";
import { Ban, Clock3, LockKeyhole, Trash2 } from "lucide-react";
import type { SharedPost } from "@/lib/social";
import { MemberAvatar } from "./member-avatar";
import { Poster } from "./poster";
export function SharedMessage({ item, tr }: { item: SharedPost; tr: boolean }) {
  const card = "block w-64 max-w-full rounded-2xl border bg-card p-3 text-foreground";
  if (item.state === "open") {
    const content = (
      <>
        <div className="flex items-center gap-2">
          <MemberAvatar name={item.name} src={item.avatar} />
          <strong className="truncate text-xs">
            @{item.username} <OfficialMark id={item.authorId} />
          </strong>
        </div>
        <div className="mt-2 flex min-w-0 gap-3">
          {item.poster && (
            <Poster
              filmRef={item.filmRef ?? undefined}
              className="w-14 shrink-0 self-start"
              src={item.poster}
              title={item.title ?? ""}
            />
          )}
          <div className="min-w-0">
            {item.title && (
              <h4 className="font-display font-semibold">
                <FilmName filmRef={item.filmRef ?? undefined} title={item.title} />
              </h4>
            )}
            <p className="line-clamp-4 whitespace-pre-wrap text-sm">
              {item.spoiler
                ? tr
                  ? "Spoiler içeriyor"
                  : "Contains spoilers"
                : item.body ||
                  (item.photo
                    ? tr
                      ? "Fotoğraflı gönderi"
                      : "Photo post"
                    : tr
                      ? "Gönderi"
                      : "Post")}
            </p>
          </div>
        </div>
        <span className="mt-3 block border-t pt-2 text-center text-xs font-semibold">
          {tr ? "Gönderiyi gör" : "View post"}
        </span>
      </>
    );
    return item.target.includes("_") ? (
      <Link className={card} to="/feed" search={{ tab: "post", post: item.target }}>
        {content}
      </Link>
    ) : (
      <Link className={card} to="/review/$id" params={{ id: item.target }}>
        {content}
      </Link>
    );
  }
  const Icon =
    item.state === "pending"
      ? Clock3
      : item.state === "private"
        ? LockKeyhole
        : item.state === "deleted"
          ? Trash2
          : Ban;
  const labels = tr
    ? {
        pending: "Takip isteğin onay bekliyor",
        private: "Bu gönderi gizli",
        deleted: "Bu gönderi artık mevcut değil",
        unavailable: "Bu gönderiye erişilemiyor",
      }
    : {
        pending: "Follow request pending",
        private: "This post is private",
        deleted: "This post is no longer available",
        unavailable: "Post unavailable",
      };
  return (
    <div className={card + " text-center"}>
      <span className="mx-auto mb-2 grid size-10 place-items-center rounded-full bg-secondary">
        <Icon className="size-5" />
      </span>
      <strong className="text-sm">{labels[item.state]}</strong>
      {"username" in item && (
        <>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {tr
              ? "Gönderiyi yalnızca hesabın onaylı takipçileri görebilir."
              : "Only approved followers can view this post."}
          </p>
          <Link
            to="/u/$username"
            params={{ username: item.username }}
            className="mt-3 inline-flex rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
          >
            {tr ? "Profili görüntüle" : "View profile"}
          </Link>
        </>
      )}
    </div>
  );
}
