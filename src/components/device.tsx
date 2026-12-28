import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { signalStatus } from "@/lib/chat.functions";
import { supabase } from "@/integrations/supabase/client";
import { clearCopies, getExclusions, getTopic, syncLibrary } from "@/lib/device.functions";
import { cloudJSON, libraryData, syncPlan, type CloudCopy } from "@/lib/device-sync";
import { useMe } from "@/hooks/use-me";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { showcaseData } from "@/lib/showcase";
import { refreshShowcase } from "@/lib/text-posts.functions";
import { toast } from "sonner";
export function DeviceServices({ me }: { me: string }) {
  const qc = useQueryClient(),
    topic = useServerFn(getTopic);
  const signal = useServerFn(signalStatus);
  const load = useServerFn(getExclusions);
  useQuery({
    queryKey: ["blocks", me],
    queryFn: () => load(),
    refetchInterval: 60000,
    staleTime: 60000,
    gcTime: 0,
    retry: 1,
  });
  const q = useQuery({
    queryKey: ["wake", me],
    queryFn: () => topic(),
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
  });
  useEffect(() => {
    if (!q.data) return;
    let timer: number | undefined;
    const keys = new Set<string>();
    function schedule(...names: string[]) {
      names.forEach((n) => keys.add(n));
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        for (const k of keys) void qc.invalidateQueries({ queryKey: [k] });
        keys.clear();
        timer = undefined;
      }, 400);
    }
    const channel = supabase
      .channel("wake-" + q.data)
      .on("broadcast", { event: "status" }, ({ payload }) => {
        if (payload?.type === "probe") {
          if (document.visibilityState === "visible")
            void signal({
              data: { room: payload.room, type: "online", target: payload.from },
            }).catch(() => undefined);
        } else if (payload)
          window.dispatchEvent(new CustomEvent("cinelog-status", { detail: payload }));
      })
      .on("broadcast", { event: "call" }, ({ payload }) => {
        window.dispatchEvent(new CustomEvent("cinelog-call", { detail: payload }));
      })
      .on("broadcast", { event: "refresh" }, ({ payload }) => {
        if (payload?.kind === "library") schedule("device-copy");
        if (payload?.kind === "chat") schedule("chat");
        if (payload?.kind === "activity")
          schedule("activity", "stream-updates", "text-posts", "reviews");
        if (payload?.kind === "block")
          schedule("chat", "profile", "reviews", "text-posts", "activity", "blocks");
      })
      .subscribe();
    const follows = supabase
      .channel("links-" + q.data)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "follows", filter: "following_id=eq." + me },
        () => schedule("activity", "counts", "requests"),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "follows", filter: "follower_id=eq." + me },
        () => schedule("activity", "counts", "follows"),
      )
      .subscribe();
    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
      void supabase.removeChannel(follows);
    };
  }, [q.data, me, qc, signal]);
  const { prefs } = useLibrary();
  return (
    <>
      {prefs.autoSync && <AutoSync me={me} />}
      {prefs.showcase && prefs.pendingShowcase && (
        <PublishChanges me={me} revision={prefs.pendingShowcase} />
      )}
    </>
  );
}
function PublishChanges({ me, revision }: { me: string; revision: string }) {
  const { prefs, update } = useLibrary();
  const publish = useServerFn(refreshShowcase);
  const qc = useQueryClient();
  const tr = useLang().lang === "tr";
  const selection = prefs.showcase;
  const json = selection
    ? JSON.stringify(showcaseData(prefs, selection.chosen, selection.key))
    : "";
  const ack = useRef(update);
  useEffect(() => {
    ack.current = update;
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    if (!json || busy || failed === revision) return;
    const timer = setTimeout(() => {
      setBusy(true);
      void publish({ data: JSON.parse(json) })
        .then((ok) => {
          ack.current((p) =>
            p.pendingShowcase !== revision
              ? {}
              : ok
                ? { pendingShowcase: null }
                : { showcase: null },
          );
          void qc.invalidateQueries({ queryKey: ["profile", "showcase", me] });
        })
        .catch(() => setFailed(revision))
        .finally(() => setBusy(false));
    }, 650);
    return () => clearTimeout(timer);
  }, [json, busy, failed, revision, publish, qc, me]);
  return failed === revision ? (
    <Button variant="outline" onClick={() => setFailed("")}>
      {tr ? "Vitrin güncellenemedi · Tekrar dene" : "Showcase update failed · Retry"}
    </Button>
  ) : null;
}
function AutoSync({ me }: { me: string }) {
  const { prefs, update } = useLibrary(),
    qc = useQueryClient(),
    sync = useServerFn(syncLibrary);
  const tr = useLang().lang === "tr";
  const key = "cinelog-base:" + me;
  const cloud = useQuery({
    queryKey: ["device-copy", me],
    queryFn: () => sync({ data: undefined }),
    refetchInterval: 60000,
    retry: 1,
    gcTime: 0,
  });
  const local = JSON.stringify(libraryData(prefs));
  const [base, setBase] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const remote = cloud.data;
  const plan = remote === undefined ? null : syncPlan(local, base, remote);
  function remember(value: string) {
    localStorage.setItem(key, value);
    setBase(value);
  }
  async function apply(action: "upload" | "download" | "same", copy: CloudCopy | null) {
    if (busy || !active.current) return;
    setBusy(true);
    try {
      if (action === "upload") {
        const saved = await sync({ data: { version: copy?.version ?? null, payload: local } });
        if (!active.current) return;
        remember(local);
        qc.setQueryData(["device-copy", me], saved);
      } else if (action === "download" && copy?.data) {
        if (
          !update({
            ...copy.data,
            cover: copy.data.cover ?? prefs.cover,
            showcase: copy.data.showcase ?? null,
          })
        )
          throw Error();
        remember(cloudJSON(copy.data));
      } else remember(local);
    } catch {
      if (active.current) {
        setError(true);
        void cloud.refetch();
      }
    } finally {
      if (active.current) setBusy(false);
    }
  }
  const run = useRef(apply);
  useEffect(() => {
    run.current = apply;
  });
  useEffect(() => {
    if (
      !plan ||
      plan === "conflict" ||
      error ||
      busy ||
      cloud.isFetching ||
      remote === undefined ||
      cloud.isError ||
      (plan === "same" && base === local)
    )
      return;
    const handle = setTimeout(() => void run.current(plan, remote), 900);
    return () => clearTimeout(handle);
  }, [plan, remote, base, local, error, busy, cloud.isFetching, cloud.isError]);
  if (!error && !cloud.isError && plan !== "conflict") return null;
  return (
    <div
      role="alert"
      className="p-3 border rounded-xl bg-card text-sm flex flex-wrap items-center gap-2"
    >
      {plan === "conflict" && remote ? (
        <>
          {!remote.data
            ? tr
              ? "Hesaptaki kopya silinmiş. Bu cihazdan yeniden oluşturulsun mu?"
              : "Cloud copy deleted. Recreate it from this device?"
            : tr
              ? "İki farklı arşiv kopyası var. Hangi kopya kullanılsın?"
              : "Different library copies. Which should be kept?"}
          {(["upload", "download"] as const)
            .filter((a) => a === "upload" || remote.data)
            .map((action) => (
              <Button
                key={action}
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      tr
                        ? "Diğer kopyanın üzerine yazılacak. Devam edilsin mi?"
                        : "Overwrite the other copy?",
                    )
                  ) {
                    setError(false);
                    void apply(action, remote);
                  }
                }}
              >
                {action === "upload"
                  ? tr
                    ? "Bu cihaz"
                    : "This device"
                  : tr
                    ? "Hesaptaki"
                    : "Cloud"}
              </Button>
            ))}
        </>
      ) : (
        <>
          {tr ? "Eşitleme duraklatıldı" : "Sync paused"}
          <Button
            size="sm"
            onClick={() => {
              setError(false);
              void cloud.refetch();
            }}
          >
            {tr ? "Yeniden dene" : "Retry"}
          </Button>
        </>
      )}
      <Button size="sm" variant="outline" onClick={() => update({ autoSync: false })}>
        {tr ? "Kapat" : "Turn off"}
      </Button>
    </div>
  );
}
export function SyncSetting() {
  const { userId } = useMe(),
    clear = useServerFn(clearCopies),
    qc = useQueryClient();
  const [pending, setPending] = useState(false);
  const { prefs, update } = useLibrary(),
    tr = useLang().lang === "tr";
  return (
    <div className="rounded-xl border p-4 space-y-3">
      <label className="block">
        <input
          type="checkbox"
          checked={prefs.autoSync}
          onChange={(e) => {
            if (update({ autoSync: e.target.checked }))
              toast.success(tr ? "Tercih kaydedildi" : "Preference saved");
          }}
        />{" "}
        {tr ? "Bu cihazda otomatik eşitle" : "Automatically sync this device"}
        <small className="block text-muted-foreground mt-2">
          {tr
            ? "Kapak fotoğrafı, vitrin seçimi, listeler, favoriler, kayıtlar, sabitler, hedefler, tekrar izlemeler, sessize alma, gizlenenler, görünüm ve bildirim tercihleri hesabınla eşitlenir. Diğer cihazda da aç. Kapatmak bulut kopyasını silmez."
            : "Sync cover photo, showcase selections, lists, favourites, bookmarks, pins, goals, rewatches, mutes, hidden items, display and notification preferences. Enable on each device. Turning it off keeps the cloud copy."}
        </small>
      </label>
      <Button
        variant="outline"
        size="sm"
        disabled={pending || !userId}
        onClick={async () => {
          if (
            !userId ||
            !confirm(
              tr
                ? "Hesaptaki otomatik kopya, manuel yedek ve profil vitrini silinecek. Cihaz verileri, gönderiler, mesajlar ve hesap kalacak. Devam edilsin mi?"
                : "Delete automatic copy, manual backup and shared showcase? Local data, posts, messages and account will remain.",
            )
          )
            return;
          if (!update({ autoSync: false })) return;
          setPending(true);
          try {
            await clear();
            update({ showcase: null });
            qc.removeQueries({ queryKey: ["device-copy", userId] });
            await qc.invalidateQueries({ queryKey: ["profile", "showcase"] });
            localStorage.removeItem("cinelog-base:" + userId);
            toast.success(tr ? "Kopyalar silindi" : "Copies deleted");
          } catch {
            toast.error(
              tr ? "Silme tamamlanamadı. Tekrar dene." : "Cleanup incomplete. Try again.",
            );
          } finally {
            setPending(false);
          }
        }}
      >
        {tr ? "Bulut kopyalarını ve vitrini sil" : "Delete cloud copies and showcase"}
      </Button>
    </div>
  );
}
