import { Bell, BellRing } from "lucide-react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { toast } from "sonner";

export function ReviewBell({ me, author }: { me: string; author: string }) {
  const tr = useLang().lang === "tr";
  const client = useQueryClient();
  const db = supabase as unknown as SupabaseClient;
  const queryKey = ["profile", "review-alerts", me, author];
  const status = useQuery({
    queryKey,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await db
        .from("review_alerts")
        .select("author")
        .eq("member", me)
        .eq("author", author)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  const toggle = useMutation({
    mutationFn: async (active: boolean) => {
      const table = db.from("review_alerts");
      const { error } = await (active
        ? table.insert({ author })
        : table.delete().eq("member", me).eq("author", author));
      if (error) throw error;
      return active;
    },
    onSuccess: (active) => {
      client.setQueryData(queryKey, active);
      void client.invalidateQueries({ queryKey: ["activity", me] });
      void client.invalidateQueries({ queryKey: ["archive", me] });
      toast.success(
        active
          ? tr
            ? "Yeni incelemeler Bildirimler’e gelecek."
            : "New reviews will appear in Notifications."
          : tr
            ? "İnceleme bildirimleri kapatıldı."
            : "Review alerts off.",
      );
    },
    onError: () => {
      void status.refetch();
      toast.error(tr ? "Tercih kaydedilemedi." : "Could not save preference.");
    },
  });
  const Icon = status.data ? BellRing : Bell;
  return (
    <Button
      size="sm"
      variant={status.data ? "default" : "outline"}
      className="rounded-full"
      aria-pressed={!!status.data}
      disabled={status.isFetching || toggle.isPending}
      onClick={() => (status.isError ? void status.refetch() : toggle.mutate(!status.data))}
    >
      <Icon className="size-4" />
      {status.isError
        ? tr
          ? "Tekrar dene"
          : "Retry"
        : status.data
          ? tr
            ? "İnceleme bildirimleri açık"
            : "Review alerts on"
          : tr
            ? "Yeni incelemeleri bildir"
            : "Notify me of reviews"}
    </Button>
  );
}
