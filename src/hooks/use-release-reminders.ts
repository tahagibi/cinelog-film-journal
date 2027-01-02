import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { releaseReminder, type ReminderAction } from "@/lib/release-reminders.functions";
import { useMe } from "./use-me";

export function useReleaseReminders(poll = false) {
  const { userId, profile } = useMe();
  const qc = useQueryClient();
  const call = useServerFn(releaseReminder);
  const key = ["release-reminders", userId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => call({ data: { op: "list" } }),
    enabled: !!userId && !!profile,
    staleTime: 60000,
    refetchInterval: poll ? 120000 : false,
    retry: 1,
  });
  const change = useMutation({
    mutationFn: (data: ReminderAction) => call({ data }),
    onSuccess: (rows) => qc.setQueryData(key, rows),
    onError: () => void qc.invalidateQueries({ queryKey: key }),
  });
  const rows = query.data ?? [];
  const alerts = rows.filter((row) => row.triggered_at && !row.read_at);
  return { rows, alerts, query, change };
}
