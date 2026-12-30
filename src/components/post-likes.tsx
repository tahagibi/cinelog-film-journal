import { useEntryState, useResumePages } from "@/hooks/use-entry-state";
import { OfficialMark } from "./official";

import { Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart, LoaderCircle, X } from "lucide-react";
import { getPostLikers } from "@/lib/text-posts.functions";
import { MemberAvatar } from "./member-avatar";
import { FollowButton } from "./follow-button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "./ui/drawer";

type Props = { target: string; count: number; tr: boolean; viewer: string | null | undefined };
export function PostLikes(props: Props) {
  const { count, tr } = props;
  const [panel, setPanel] = useEntryState<"sheet" | "modal" | null>("likes." + props.target, null);
  const close = () => setPanel(null);
  const title = (
    <span className="flex items-center gap-2.5 border-b px-5 pb-4 pt-5 pr-14 text-base font-semibold">
      <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
        <Heart className="size-4 fill-current" />
      </span>
      {tr ? "Beğenenler" : "Likes"}
      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
        {count}
      </span>
    </span>
  );
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={!!panel}
        aria-label={
          tr
            ? count + " beğeni · Beğenenleri gör"
            : count + (count === 1 ? " like" : " likes") + " · View likes"
        }
        className="min-h-9 min-w-8 cursor-pointer rounded-md px-1 text-center text-[13px] font-medium tabular-nums text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
        onClick={() =>
          setPanel(window.matchMedia("(max-width: 639px)").matches ? "sheet" : "modal")
        }
      >
        {count}
      </button>
      {panel === "sheet" && (
        <Drawer
          open
          onOpenChange={(v) => {
            if (!v) close();
          }}
          shouldScaleBackground={false}
        >
          <DrawerContent
            aria-describedby={undefined}
            className="max-h-[82dvh] rounded-t-3xl bg-card pb-[max(0.75rem,env(safe-area-inset-bottom))] [&>div:first-child]:mt-2.5 [&>div:first-child]:h-1 [&>div:first-child]:w-10 [&>div:first-child]:bg-muted-foreground/40"
          >
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerClose
              aria-label={tr ? "Kapat" : "Close"}
              className="absolute right-4 top-8 grid size-9 cursor-pointer place-items-center rounded-full bg-secondary"
            >
              <X size={17} />
            </DrawerClose>
            <People {...props} />
          </DrawerContent>
        </Drawer>
      )}
      {panel === "modal" && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) close();
          }}
        >
          <DialogContent
            aria-describedby={undefined}
            className="flex max-h-[min(76dvh,38rem)] max-w-[26rem] flex-col gap-0 overflow-hidden rounded-3xl bg-card p-0 pb-2 sm:rounded-3xl [&>button]:top-5 [&>button]:rounded-full [&>button]:bg-secondary [&>button]:p-2"
          >
            <DialogTitle>{title}</DialogTitle>
            <People {...props} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function People({ target, tr, viewer }: Props) {
  const load = useServerFn(getPostLikers);
  const q = useInfiniteQuery({
    queryKey: ["post-likers", viewer, target],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => load({ data: { target, offset: pageParam } }),
    getNextPageParam: (p) => p.next ?? undefined,
    retry: 1,
    gcTime: 0,
    refetchInterval: 30000,
  });
  useResumePages("likes." + target, q);
  const people = [...new Map(q.data?.pages.flatMap((p) => p.items).map((p) => [p.id, p])).values()];
  return (
    <div
      data-resume={"likes." + target}
      className="min-h-0 overflow-y-auto overscroll-contain px-3 py-1"
    >
      {q.isPending ? (
        <div role="status" className="grid h-32 place-items-center text-muted-foreground">
          <LoaderCircle
            className="size-5 animate-spin"
            aria-label={tr ? "Yükleniyor" : "Loading"}
          />
        </div>
      ) : q.isError ? (
        <div className="py-8 text-center text-sm">
          <p>{tr ? "Beğenenler yüklenemedi." : "Could not load likes."}</p>
          <button
            type="button"
            className="mt-3 cursor-pointer rounded-full border px-4 py-2"
            onClick={() => void q.refetch()}
          >
            {tr ? "Tekrar dene" : "Retry"}
          </button>
        </div>
      ) : (
        <>
          {!people.length && !q.hasNextPage && (
            <div className="flex min-h-36 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <Heart size={25} />
              {tr ? "Gösterilecek beğeni yok." : "No likes to show."}
            </div>
          )}
          <ul className="divide-y divide-border/60">
            {people.map((person) => (
              <li key={person.id} className="flex items-center gap-2 px-1 py-3 sm:px-2">
                <Link
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg hover:text-primary"
                  to="/u/$username"
                  params={{ username: person.username }}
                >
                  <MemberAvatar
                    src={person.photo}
                    name={person.name}
                    className="size-11 text-sm ring-1 ring-border"
                  />
                  <span className="min-w-0">
                    <strong className="block truncate text-sm font-semibold">
                      {person.name} <OfficialMark id={person.id} />
                    </strong>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{person.username}
                    </span>
                  </span>
                </Link>
                {viewer !== person.id && (
                  <span className="shrink-0 [&>button]:rounded-full">
                    <FollowButton name={person.name} targetId={person.id} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          {q.hasNextPage && (
            <button
              type="button"
              disabled={q.isFetching}
              className="my-2 w-full cursor-pointer rounded-full border py-2 text-sm hover:bg-secondary"
              onClick={() => void q.fetchNextPage()}
            >
              {tr ? "Daha fazla göster" : "Show more"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
