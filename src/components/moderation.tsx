import { ChoiceMenu } from "@/components/choice-menu";
import { displayDate } from "@/lib/display-date";
import { useState } from "react";
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { Megaphone, Shield, Trash2 } from "lucide-react";
import { community, type Member, type Ticket } from "@/lib/community";
import { takeDown } from "@/lib/device.functions";
import { useLang } from "@/lib/i18n";
import { Bulletin } from "./bulletins";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { toast } from "sonner";

export function Confirm({
  trigger,
  title,
  description,
  children,
  disabled,
  action,
  danger = false,
}: {
  trigger: React.ReactElement;
  title: string;
  description: string;
  children?: React.ReactNode;
  disabled?: boolean;
  action: () => Promise<unknown>;
  danger?: boolean;
}) {
  const [open, set] = useState(false);
  const tr = useLang().lang === "tr",
    cache = useQueryClient();
  const save = useMutation({
    mutationFn: action,
    retry: false,
    onSuccess: async () => {
      set(false);
      toast.success(tr ? "İşlem tamamlandı." : "Done.");
      await cache.invalidateQueries();
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!save.isPending) {
          set(v);
          save.reset();
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-card [overflow-wrap:anywhere]">
        <DialogTitle className="pr-6 font-display text-2xl">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
        {save.error && (
          <p role="alert">
            {tr
              ? "İşlem doğrulanamadı. Paneli yenileyip kontrol et."
              : "Could not confirm. Refresh and check."}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={save.isPending} onClick={() => set(false)}>
            {tr ? "Vazgeç" : "Cancel"}
          </Button>
          <Button
            variant={danger ? "destructive" : "default"}
            disabled={disabled || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? "…" : title}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function AccountControl({ row }: { row: Member }) {
  const tr = useLang().lang === "tr",
    lock = row.restriction;
  const [reason, setReason] = useState(""),
    [days, setDays] = useState(1);
  const name = row.username ? "@" + row.username : row.email || row.id;
  const label = lock
    ? tr
      ? "Kısıtlamayı kaldır"
      : "Restore access"
    : days === 0
      ? tr
        ? "Kalıcı olarak yasakla"
        : "Ban indefinitely"
      : tr
        ? "Uzaklaştır"
        : "Suspend";
  return (
    <div className="space-y-2 pt-3">
      {lock && (
        <p>
          {lock.expires
            ? (tr ? "Uzaklaştırma bitişi · " : "Suspended until · ") +
              displayDate(lock.expires, tr, "stamp")
            : tr
              ? "Kalıcı yasak"
              : "Banned"}{" "}
          · {lock.reason}
        </p>
      )}
      <Confirm
        trigger={
          <Button size="sm" variant="outline">
            <Shield />
            {lock ? label : tr ? "Hesabı kısıtla" : "Restrict account"}
          </Button>
        }
        title={label}
        danger={!lock}
        description={
          name +
          " · " +
          (lock
            ? tr
              ? "Hesap CineLog’a yeniden erişebilecek."
              : "Access will be restored."
            : tr
              ? "Bu hesabın CineLog’a erişimi duracak. İçerikleri korunacak."
              : "Access will stop. Content will remain.")
        }
        disabled={!lock && reason.trim().length < 3}
        action={async () => {
          await community("cl_restrict", {
            member_in: row.id,
            days_in: lock ? -1 : days,
            reason_in: lock ? "" : reason.trim(),
          });
          setReason("");
          setDays(1);
        }}
      >
        {!lock && (
          <>
            <ChoiceMenu
              aria-label={tr ? "Süre" : "Duration"}
              value={days}
              onValueChange={(choice) => setDays(Number(choice))}
            >
              {[1, 3, 7, 30].map((n) => (
                <option key={n} value={n}>
                  {n} {tr ? "gün" : n === 1 ? "day" : "days"}
                </option>
              ))}
              <option value="0">{tr ? "Kalıcı yasak" : "Indefinite ban"}</option>
            </ChoiceMenu>
            <label className="space-y-2 text-sm">
              {tr
                ? "Kullanıcıya gösterilecek gerekçe (en az 3 karakter)"
                : "Reason shown to member (at least 3 characters)"}
              <Textarea
                value={reason}
                maxLength={300}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </>
        )}
      </Confirm>
    </div>
  );
}
export function Removal({ row, label }: { row: Ticket; label: string }) {
  const tr = useLang().lang === "tr";
  if (!row.kind || row.kind === "profile") return null;
  if (row.removed_at) return <p>{tr ? "İçerik kaldırıldı" : "Removed"}</p>;
  const title = tr ? "İçeriği kaldır" : "Remove content";
  return (
    <Confirm
      danger
      trigger={
        <Button size="sm" variant="outline" className="ml-1">
          <Trash2 />
          {title}
        </Button>
      }
      title={title}
      description={[
        row.target ? "@" + row.target : row.author,
        row.reply ? (tr ? "Yanıt" : "Reply") : label,
        row.reply || row.ref,
        row.kind !== "message"
          ? tr
            ? "30 gün içinde geri yükleyebilirsin."
            : "Restorable for 30 days."
          : tr
            ? "Kalıcı olarak silinecek. Bağlı yorumlar ve ekler de silinebilir. Bu işlem geri alınamaz."
            : "Permanently deletes this item and may delete attached replies and media. This cannot be undone.",
      ].join(" · ")}
      action={async () => {
        if (row.kind === "message") return takeDown({ data: row.id });
        if (!row.ref || (row.kind !== "post" && row.kind !== "review" && row.kind !== "comment"))
          throw Error("Invalid");
        const { office } = await import("@/lib/official.functions");
        return office({
          data: {
            op: "change",
            target: { kind: row.kind, ref: row.ref, reply: row.reply },
            restore: false,
          },
        });
      }}
    />
  );
}
export function AnnouncementControl({ id }: { id: string }) {
  const tr = useLang().lang === "tr";
  const [title, setTitle] = useState(""),
    [body, setBody] = useState("");
  const list = useQuery({
    queryKey: ["bulletins", id],
    queryFn: () => community("cl_board", undefined),
    refetchInterval: 30000,
  });
  const publish = tr ? "Duyuruyu yayınla" : "Publish announcement";
  return (
    <details className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        <Megaphone className="mr-2 inline size-4" />
        {tr ? "Acil sistem uyarıları" : "System alerts"}
      </summary>
      <div className="mt-4 space-y-3">
        <Input
          maxLength={90}
          placeholder={tr ? "Duyuru başlığı" : "Announcement title"}
          aria-label={tr ? "Başlık" : "Title"}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Textarea
          rows={4}
          maxLength={1200}
          placeholder={tr ? "Üyelere ne söylemek istersin?" : "Write an announcement"}
          aria-label={tr ? "Duyuru metni" : "Announcement body"}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <Confirm
          title={publish}
          trigger={
            <Button disabled={!title.trim() || !body.trim()}>{tr ? "Önizle" : "Preview"}</Button>
          }
          description={
            tr
              ? "Tüm üyelerin akışında ve bildirimlerinde görünecek."
              : "Visible to all members in their feeds and notifications."
          }
          action={async () => {
            await community("cl_notice", {
              op: "publish",
              notice_id: null,
              title_in: title.trim(),
              body_in: body.trim(),
            });
            setTitle("");
            setBody("");
          }}
        >
          <Bulletin title={title.trim()} body={body.trim()} />
        </Confirm>
        {list.isError && (
          <p role="alert">{tr ? "Duyurular yüklenemedi." : "Announcements unavailable."}</p>
        )}
        {list.data &&
          !list.data.blocked &&
          list.data.notices?.map((n) => (
            <div
              key={n.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm [overflow-wrap:anywhere]"
            >
              <span>{n.title}</span>
              <Confirm
                title={tr ? "Duyuruyu geri çek" : "Withdraw announcement"}
                trigger={
                  <Button variant="outline" size="sm">
                    {tr ? "Geri çek" : "Withdraw"}
                  </Button>
                }
                description={
                  tr
                    ? "Akıştan ve bildirimlerden kaldırılacak."
                    : "Will be removed from feeds and notifications."
                }
                action={() =>
                  community("cl_notice", {
                    op: "withdraw",
                    notice_id: n.id,
                    title_in: "",
                    body_in: "",
                  })
                }
              >
                <Bulletin {...n} />
              </Confirm>
            </div>
          ))}
      </div>
    </details>
  );
}
