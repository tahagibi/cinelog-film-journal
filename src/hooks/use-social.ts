import { refreshAccess } from "@/lib/access-cache";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { community, type Social } from "@/lib/social";
import { useLang } from "@/lib/i18n";
import { useMe } from "./use-me";
export function useSocial(poll = false) {
  const { userId } = useMe();
  const tr = useLang().lang === "tr";
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: ["social", userId],
    queryFn: () => community<Social>("inbox"),
    enabled: !!userId,
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: poll,
    refetchInterval: (q) => (!poll || q.state.error ? false : 15000),
  });
  const change = useMutation({
    mutationFn: ({ action, payload }: { action: string; payload: object }) =>
      community<unknown>(action, payload),
    onSuccess: (_, v) =>
      v.action === "block"
        ? refreshAccess(qc, "block")
        : Promise.all(
            ["social", "posts", "reviews", "comments"].map((k) =>
              qc.invalidateQueries({ queryKey: [k] }),
            ),
          ),
    onError: () => toast.error(tr ? "İşlem tamamlanamadı." : "Action failed."),
  });
  function send(action: string, payload: object = {}, done?: (result: unknown) => void) {
    if (!change.isPending)
      change.mutate({ action, payload }, { onSuccess: (result) => done?.(result) });
  }
  const reason =
    state.error?.message === "unavailable"
      ? tr
        ? "Bu özellik henüz kullanıma açılmadı."
        : "This feature is not available yet."
      : tr
        ? "Sosyal hizmete ulaşılamadı."
        : "Social service unavailable.";
  return { state, send, busy: change.isPending, reason, tr, userId };
}
