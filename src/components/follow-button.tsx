import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useFollowLinks, useMe } from "@/hooks/use-me";
import { follow, unfollow, type FollowState } from "@/lib/api";

export function useFollowState(targetId: string): FollowState {
  const links = useFollowLinks();
  const link = links.data?.find((l) => l.following_id === targetId);
  return link ? (link.status === "accepted" ? "accepted" : "pending") : "none";
}

export function FollowButton({ targetId, name, size = "sm" }: { targetId: string; name: string; size?: "sm" | "default" }) {
  const { userId } = useMe();
  const links = useFollowLinks();
  const state = useFollowState(targetId);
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
      ]),
    onError: (e) => toast.error(e.message),
  });
  if (!userId || userId === targetId) return null;
  const label = state === "none" ? "Follow" : state === "pending" ? "Requested" : "Following";
  return (
    <Button
      size={size}
      variant={state === "none" ? "default" : "outline"}
      disabled={change.isPending || links.isPending}
      aria-label={
        state === "none" ? `Follow ${name}` : state === "pending" ? `Cancel follow request to ${name}` : `Unfollow ${name}`
      }
      onClick={() => change.mutate()}
    >
      {label}
    </Button>
  );
}
