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
  const change = useMutation({
    mutationFn: () => (state === "none" ? follow(userId!, targetId) : unfollow(userId!, targetId)),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["follows"] }),
        qc.invalidateQueries({ queryKey: ["reviews"] }),
        qc.invalidateQueries({ queryKey: ["counts"] }),
        qc.invalidateQueries({ queryKey: ["suggested"] }),
        qc.invalidateQueries({ queryKey: ["films-of"] }),
        qc.invalidateQueries({ queryKey: ["discovery"] }),
      ]),
    onError: (e) => toast.error(t(e.message)),
  });
  if (!userId || userId === targetId) return null;
  const label =
    state === "none" ? t("Follow") : state === "pending" ? t("Requested") : t("Following");
  return (
    <Button
      size={size}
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
