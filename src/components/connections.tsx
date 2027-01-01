import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { useMe } from "@/hooks/use-me";
import { useExclusions } from "@/hooks/use-exclusions";
import { OfficialMark } from "./official";

import { Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { connections, profileConnections } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { MemberAvatar } from "./member-avatar";
import { FollowButton } from "./follow-button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ErrorNote } from "./states";
export function Connections({
  me,
  kind,
  total,
}: {
  me: string;
  kind: "followers" | "following";
  total: number | undefined;
}) {
  const { userId } = useMe();
  const blocked = useExclusions(userId);
  const [open, setOpen] = useEntryState("connections.open." + me + kind, false);
  const [q, setQ] = useEntryState("connections.q." + me + kind, "");
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const list = useInfiniteQuery({
    queryKey: ["follows", "connections", userId, me, kind, q],
    enabled: open && !!userId,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: open ? 30000 : false,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      (me === userId ? connections : profileConnections)(me, kind, pageParam, q),
    getNextPageParam: (p, pages) => (p.length > 30 ? pages.length : undefined),
  });
  return (
    <Dialog
      open={open && !!userId}
      onOpenChange={(v) => {
        setOpen(v);
        setQ("");
      }}
    >
      <DialogTrigger className="-mx-1.5 -my-1 cursor-pointer rounded-md px-1.5 py-1 underline-offset-4 transition-colors hover:bg-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring">
        <strong>{total ?? "–"}</strong> {t(kind)}
      </DialogTrigger>
      <DialogContent
        className="w-[calc(100%-1.5rem)] grid-cols-1 rounded-2xl bg-card"
        aria-describedby={undefined}
      >
        <DialogTitle className="capitalize">{t(kind)}</DialogTitle>
        <Input
          type="search"
          aria-label={tr ? "Kişi ara" : "Search members"}
          placeholder={tr ? "Ad veya @kullanıcıadı" : "Name or @username"}
          maxLength={60}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div
          data-resume={"connections-" + kind}
          key={q}
          className="max-h-[55dvh] overflow-y-auto divide-y"
        >
          {list.isPending ? (
            <CineLoading compact />
          ) : list.isError ? (
            <ErrorNote
              message={tr ? "Takip listesi yüklenemedi." : "Could not load this list."}
              onRetry={() => void list.refetch()}
            />
          ) : !list.data.pages[0]?.length ? (
            <p className="py-5 text-center">
              {tr ? "Gösterilecek hesap yok." : "No accounts found."}
            </p>
          ) : (
            list.data.pages
              .flatMap((p) => p.slice(0, 30))
              .filter((person) => !blocked.includes(person.user_id))
              .map((person) => (
                <div key={person.user_id} className="flex items-center gap-3 py-3">
                  <Link
                    className="flex min-w-0 flex-1 items-center gap-3"
                    to="/u/$username"
                    params={{ username: person.username }}
                  >
                    <MemberAvatar name={person.display_name} src={person.avatar_url} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {person.display_name} <OfficialMark id={person.user_id} />
                      </p>
                      <p className="truncate text-sm text-muted-foreground">@{person.username}</p>
                    </div>
                  </Link>
                  {userId !== person.user_id && (
                    <FollowButton targetId={person.user_id} name={person.display_name} />
                  )}
                </div>
              ))
          )}
          {list.hasNextPage && (
            <Button disabled={list.isFetching} onClick={() => void list.fetchNextPage()}>
              {t("Load more")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
