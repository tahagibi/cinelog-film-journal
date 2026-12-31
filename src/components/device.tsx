import { refreshAccess } from "@/lib/access-cache";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { signalStatus } from "@/lib/chat.functions";
import { supabase } from "@/integrations/supabase/client";
import { clearCopies, getExclusions, getTopic, syncLibrary } from "@/lib/device.functions";
import { cloudJSON, libraryData, syncPlan, type CloudCopy } from "@/lib/device-sync";
import { useMe } from "@/hooks/use-me";
import { initial, useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { profileChanges, profileFields, publicLists } from "@/lib/showcase";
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
      .on("broadcast", { event: "refresh" }, ({ payload }) => {
        if (payload?.kind === "library") schedule("device-copy");
        if (payload?.kind === "chat") schedule("chat");
        if (payload?.kind === "activity")
          schedule("activity", "stream-updates", "text-posts", "reviews");
        if (payload?.kind === "block") void refreshAccess(qc, "block");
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
        () => void refreshAccess(qc, "follow"),
      )
      .subscribe();
    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
      void supabase.removeChannel(follows);
    };
  }, [q.data, me, qc, signal]);
  const { prefs, update } = useLibrary();
  useEffect(() => {
    if (prefs.profileStarted) return;
    update((current) => {
      if (current.profileStarted) return {};
      const fields: string[] = profileFields.filter((k) => current[k].length > 0);
      if (current.pendingShowcase && !current.profileFields)
        fields.push(...profileFields, ...publicLists(current).map((l) => "list:" + l.name));
      return {
        profileStarted: true,
        ...(!current.profileFields && fields.length
          ? {
              pendingShowcase: crypto.randomUUID(),
              profileFields: fields,
              initialProfile: !current.pendingShowcase,
            }
          : {}),
      };
    });
  }, [prefs, update]);
  return (
    <>
      {prefs.autoSync && <AutoSync me={me} />}
      {prefs.pendingShowcase && <PublishChanges me={me} revision={prefs.pendingShowcase} />}
    </>
  );
}
function PublishChanges({ me, revision }: { me: string; revision: string }) {
  const { prefs, update } = useLibrary();
  const publish = useServerFn(refreshShowcase);
  const qc = useQueryClient();
  const tr = useLang().lang === "tr";
  const json = JSON.stringify(profileChanges(prefs));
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
        .then(() => {
          ack.current((p) =>
            p.pendingShowcase !== revision
              ? {}
              : { pendingShowcase: null, profileFields: [], initialProfile: false },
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
      {tr ? "Profil güncellenemedi · Tekrar dene" : "Profile update failed · Retry"}
    </Button>
  ) : null;
}
const blankLibrary = JSON.stringify(libraryData(initial));
function AutoSync({ me }: { me: string }) {
  const { prefs, update } = useLibrary(),
    qc = useQueryClient(),
    sync = useServerFn(syncLibrary);
  const tr = useLang().lang === "tr";
  const key = "cinelog-base:" + me;
  const cloud = useQuery({
    queryKey: ["device-copy", me],
    queryFn: () => sync({ data: undefined }),
    staleTime: 0,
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
  const plan = remote === undefined ? null : syncPlan(local, base, remote, blankLibrary);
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
        if (!saved?.data) throw Error();
        remember(local);
        qc.setQueryData(["device-copy", me], saved);
      } else if (action === "download" && copy?.data) {
        if (
          !update((current) => {
            if (!current.autoSync || JSON.stringify(libraryData(current)) !== local) throw Error();
            return {
              ...copy.data,
              cover: copy.data!.cover ?? current.cover,
              showcase: copy.data!.showcase ?? null,
            };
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
      plan === "idle" ||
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
            ? "Kapak fotoğrafı, liste görünürlüğü, listeler, favoriler, kayıtlar, sabitler, hedefler, tekrar izlemeler, sessize alma, gizlenenler, görünüm ve bildirim tercihleri hesabınla eşitlenir. Yeni cihazlarda varsayılan olarak açık. Daha önce kapalı olan cihazlarda buradan açabilirsin. Kapatmak bulut kopyasını silmez."
            : "Sync cover photo, list visibility, lists, favourites, bookmarks, pins, goals, rewatches, mutes, hidden items, display and notification preferences. On by default on new devices. Enable it here on devices where it was off. Turning it off keeps the cloud copy."}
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
                ? "Hesaptaki otomatik kopya, manuel yedek ve paylaşılan profil içerikleri silinecek. Cihaz verileri, gönderiler, mesajlar ve hesap kalacak. Devam edilsin mi?"
                : "Delete automatic copy, manual backup and shared profile content? Local data, posts, messages and account will remain.",
            )
          )
            return;
          if (!update({ autoSync: false })) return;
          setPending(true);
          try {
            await clear();
            update({
              showcase: null,
              pendingShowcase: null,
              profileFields: [],
              profileStarted: true,
            });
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
        {tr
          ? "Bulut kopyalarını ve paylaşılan profil içeriklerini sil"
          : "Delete cloud copies and shared profile content"}
      </Button>
    </div>
  );
}
