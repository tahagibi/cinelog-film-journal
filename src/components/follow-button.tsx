import { useExclusions } from "@/hooks/use-exclusions";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useFollowLinks, useMe } from "@/hooks/use-me";
import { follow, unfollow, type FollowState } from "@/lib/api";

export function FollowButton({
  targetId,
  name,
  size = "sm",
}: {
  targetId: string;
  name: string;
  size?: "sm" | "default";
}) {
  const { t } = useLang();
  const { userId } = useMe();
  const links = useFollowLinks();
  const link = links.data?.find((l) => l.following_id === targetId);
  const state: FollowState = link ? (link.status === "accepted" ? "accepted" : "pending") : "none";
  const qc = useQueryClient();
  const { prefs, update } = useLibrary();
  const change = useMutation({
    mutationFn: async () => {
      const requested = { ...prefs.requested };
      if (state === "none") {
        const row = await follow(userId!, targetId);
        if (row?.status === "pending") {
          requested[targetId] = row.created_at;
          update({ requested });
        }
      } else {
        await unfollow(userId!, targetId);
        if (requested[targetId]) {
          delete requested[targetId];
          update({ requested });
        }
      }
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["activity"] }),
        qc.invalidateQueries({ queryKey: ["follows"] }),
        qc.invalidateQueries({ queryKey: ["reviews"] }),
        qc.invalidateQueries({ queryKey: ["counts"] }),
        qc.invalidateQueries({ queryKey: ["suggested"] }),
        qc.invalidateQueries({ queryKey: ["films-of"] }),
        qc.invalidateQueries({ queryKey: ["discovery"] }),
      ]),
    onError: (e) => toast.error(t(e.message)),
  });
  if (
    (useExclusions(userId).includes(targetId) && state === "none") ||
    !userId ||
    userId === targetId
  )
    return null;
  const label =
    state === "none" ? t("Follow") : state === "pending" ? t("Requested") : t("Following");
  return (
    <Button
      size={size}
      className="cursor-pointer hover:ring-2 hover:ring-primary/40"
      variant={state === "none" ? "default" : "outline"}
      disabled={change.isPending || !links.isSuccess}
      aria-label={
        (state === "none"
          ? t("Follow")
          : state === "pending"
            ? t("Cancel request")
            : t("Unfollow")) +
        " · " +
        name
      }
      onClick={() => change.mutate()}
    >
      {label}
    </Button>
  );
}
