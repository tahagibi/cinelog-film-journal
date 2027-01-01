import { EditHistory } from "./edit-history";
import { History } from "lucide-react";
import { useTapMenu } from "@/hooks/use-tap-menu";
import { ManageItem } from "./official";
import { Report } from "@/components/report";
import { Flag, Pencil, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { getProfileByUsername, profileCounts } from "@/lib/api";
import type { ReviewItem } from "@/lib/types";
import { useLibrary } from "@/hooks/use-library";
import { useMe, useFollowLinks } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { useChat } from "@/hooks/use-chat";
import { FollowButton } from "./follow-button";
import { HoverCard, HoverCardTrigger, HoverCardContent } from "./ui/hover-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export function HoverMember({ review: r, children }: { review: ReviewItem; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { t } = useLang();
  const { userId } = useMe();
  const info = useQuery({
    queryKey: ["profile", "peek", userId, r.authorUsername],
    queryFn: () => getProfileByUsername(r.authorUsername),
    enabled: open,
  });
  const counts = useQuery({
    queryKey: ["counts", r.userId, userId],
    queryFn: () => profileCounts(r.userId),
    enabled: open,
  });
  return (
    <HoverCard open={open} onOpenChange={setOpen}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent data-card-control className="space-y-2 break-words text-sm">
        <Link
          className="font-medium hover:underline"
          to="/u/$username"
          params={{ username: r.authorUsername }}
        >
          @{r.authorUsername}
        </Link>
        {info.data?.bio && <p>{info.data.bio}</p>}
        {counts.data && (
          <p className="text-xs text-muted-foreground">
            {counts.data.followers} {t("followers")} · {counts.data.following} {t("following")}
          </p>
        )}
        <FollowButton targetId={r.userId} name={r.authorName} />
      </HoverCardContent>
    </HoverCard>
  );
}
export function ReviewOptions({
  review: r,
  onManage,
}: {
  review: ReviewItem;
  onManage: (action: "edit" | "delete") => void;
}) {
  const { userId, state, send, tr } = useChat(),
    { prefs, update } = useLibrary();
  const links = useFollowLinks();
  const muted = prefs.muted.includes(r.userId);
  const menuTap = useTapMenu();
  const [versions, showVersions] = useState(false);
  const [reporting, setReporting] = useState(false);
  const hide = prefs.hiddenReviews.includes(r.id);
  return (
    <>
      {userId !== r.userId &&
        links.isSuccess &&
        !links.data.some((l) => l.following_id === r.userId) && (
          <FollowButton targetId={r.userId} name={r.authorName} />
        )}
      <DropdownMenu {...menuTap.root}>
        <DropdownMenuTrigger
          {...menuTap.trigger}
          className="ml-auto max-sm:absolute max-sm:top-0 max-sm:right-0 cursor-pointer rounded-lg px-2 py-1 hover:bg-muted"
          aria-label={tr ? "İnceleme seçenekleri" : "Review options"}
        >
          •••
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-card-control>
          <ManageItem author={r.userId} body={r.body} target={{ kind: "review", ref: r.id }} />
          {userId === r.userId && (
            <>
              <DropdownMenuItem onSelect={() => showVersions(true)}>
                <History className="size-4" />
                {tr ? "Düzenleme geçmişi" : "Edit history"}
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer" onSelect={() => onManage("edit")}>
                <Pencil className="size-4" />
                {tr ? "İncelemeyi düzenle" : "Edit review"}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer text-destructive focus:text-destructive"
                onSelect={() => onManage("delete")}
              >
                <Trash2 className="size-4" />
                {tr ? "İncelemeyi sil" : "Delete review"}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem
            onSelect={async () => {
              try {
                await navigator.clipboard.writeText(location.origin + "/review/" + r.id);
                toast.success(tr ? "Bağlantı kopyalandı" : "Link copied");
              } catch {
                toast.error(tr ? "Kopyalanamadı" : "Could not copy");
              }
            }}
          >
            {tr ? "Bağlantıyı kopyala" : "Copy link"}
          </DropdownMenuItem>
          {userId !== r.userId && (
            <>
              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={() => {
                  if (
                    update({
                      hiddenReviews: hide
                        ? prefs.hiddenReviews.filter((i) => i !== r.id)
                        : [...prefs.hiddenReviews, r.id],
                    })
                  )
                    toast(
                      hide
                        ? tr
                          ? "Geri getirildi"
                          : "Restored"
                        : tr
                          ? "Akıştan gizlendi"
                          : "Hidden from feed",
                      {
                        action: {
                          label: tr ? "Geri al" : "Undo",
                          onClick: () => {
                            update((current) => ({
                              hiddenReviews: hide
                                ? [...new Set([...current.hiddenReviews, r.id])]
                                : current.hiddenReviews.filter((id) => id !== r.id),
                            }));
                          },
                        },
                      },
                    );
                }}
              >
                {hide
                  ? tr
                    ? "Akışta göster"
                    : "Show in feed"
                  : tr
                    ? "İlgilenmiyorum"
                    : "Not interested"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  update({
                    muted: muted
                      ? prefs.muted.filter((m) => m !== r.userId)
                      : [...prefs.muted, r.userId],
                  });
                }}
              >
                @{r.authorUsername} ·{" "}
                {muted ? (tr ? "Sesi aç" : "Unmute") : tr ? "Sessize al" : "Mute"}
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer" onSelect={() => setReporting(true)}>
                <Flag className="size-4" />
                {tr ? "Şikâyet et" : "Report"}
              </DropdownMenuItem>
              {state.data && (
                <DropdownMenuItem
                  onSelect={() => {
                    if (confirm(tr ? "Kullanıcı engellensin mi?" : "Block this member?"))
                      send("block", { user: r.userId, enabled: true });
                  }}
                >
                  {tr ? "Engelle" : "Block"}
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {versions && userId === r.userId && (
        <EditHistory id={r.id} close={() => showVersions(false)} />
      )}
      {userId !== r.userId && reporting && (
        <Report
          subject={{ kind: "review", id: r.id }}
          control={{ open: reporting, change: setReporting }}
        />
      )}
    </>
  );
}
