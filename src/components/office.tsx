import { CineLoading } from "@/components/cine-loading";
import { useEntryState, useResumePages } from "@/hooks/use-entry-state";
import { ResumeDetails } from "@/components/resume-details";
import { ChoiceMenu } from "@/components/choice-menu";
import { toast } from "sonner";
import { NotificationCard } from "./broadcasts";
import { displayDate } from "@/lib/display-date";
import { useState, useEffect } from "react";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Pin, FolderSearch, Trash2, PenLine } from "lucide-react";
import { useOwner } from "@/hooks/use-owner";
import { useMe } from "@/hooks/use-me";
import { community, type Member } from "@/lib/community";
import { office } from "@/lib/official.functions";
import {
  OFFICIAL,
  ManageContext,
  type ManageTarget,
  type Target,
  type CatalogMode,
} from "@/lib/official";
import { useLang } from "@/lib/i18n";
import { OfficialMark } from "./official";
import { AccountControl, Confirm } from "./moderation";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

export function Management({ children }: { children: React.ReactNode }) {
  const owner = useOwner();
  const [selected, select] = useState<ManageTarget | null>(null);
  const allowed = !!owner.data && !owner.error;
  return (
    <ManageContext.Provider value={allowed ? select : null}>
      {children}
      {allowed && selected && <Inspect item={selected} close={() => select(null)} />}
    </ManageContext.Provider>
  );
}
function Inspect({ item, close }: { item: ManageTarget; close: () => void }) {
  const { userId } = useMe(),
    tr = useLang().lang === "tr";
  const account = useQuery({
    queryKey: ["inspect", userId, item.author],
    queryFn: () =>
      community("cl_console", {
        section_in: "accounts",
        term: item.author,
        filter_in: "all",
        page_in: 0,
      }),
    gcTime: 0,
    enabled: item.author !== OFFICIAL,
  });
  const row = account.data?.items.find((r) => r.id === item.author) as Member | undefined;
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent className="max-h-[90dvh] overflow-auto [overflow-wrap:anywhere]">
        <DialogTitle>{tr ? "Yönetici işlemleri" : "Admin actions"}</DialogTitle>
        <DialogDescription>{item.body.slice(0, 220) || item.target.ref}</DialogDescription>
        {item.author === OFFICIAL ? (
          <span>
            CineLog <OfficialMark id={OFFICIAL} />
          </span>
        ) : row ? (
          <div className="rounded-xl border p-4 text-sm">
            <strong>@{row.username}</strong>
            <p>{row.email}</p>
            <p>
              {tr ? "Katılım" : "Joined"} · {displayDate(row.created, tr, "full")}
            </p>
            <p>
              {tr ? "Son giriş" : "Last sign-in"} ·{" "}
              {row.login ? displayDate(row.login, tr, "stamp") : "—"}
            </p>
            {row.id !== userId && <AccountControl row={row} />}
          </div>
        ) : account.isPending ? (
          <CineLoading compact />
        ) : (
          <p>{tr ? "Bağlı giriş hesabı bulunamadı." : "No linked account."}</p>
        )}
        <Trash target={item.target} done={close} />
      </DialogContent>
    </Dialog>
  );
}
function Trash({
  target,
  archive,
  done,
}: {
  target: Target;
  archive?: string | null;
  done?: () => void;
}) {
  const tr = useLang().lang === "tr",
    restore = archive !== undefined;
  const label = restore
    ? tr
      ? "Geri yükle"
      : "Restore"
    : tr
      ? "İçeriği kaldır"
      : "Remove content";
  return (
    <Confirm
      title={label}
      danger={!restore}
      trigger={
        <Button size="sm" variant="outline">
          {!restore && <Trash2 />}
          {label}
        </Button>
      }
      description={
        (restore
          ? tr
            ? "İçerik önceki görünürlük kurallarıyla geri gelecek."
            : "Restore with original visibility."
          : tr
            ? "İçerik gizlenecek. 30 gün boyunca geri yükleyebilirsin."
            : "Hide and allow restoration for 30 days.") +
        " · " +
        (target.reply || target.ref)
      }
      action={async () => {
        await office({ data: { op: "change", target, restore, archive: archive ?? null } });
        done?.();
      }}
    />
  );
}
function Identity() {
  return (
    <Link
      to="/u/$username"
      params={{ username: "cinelog" }}
      className="inline-flex items-center gap-2 text-sm"
    >
      <img className="size-9 rounded-full" src="/favicon.svg" alt="" />
      <strong>CineLog</strong>
      <OfficialMark id={OFFICIAL} />
      <span className="text-muted-foreground">@cinelog</span>
    </Link>
  );
}
function Composer({ posted }: { posted: () => void }) {
  const tr = useLang().lang === "tr";
  const [body, set] = useState(""),
    [pin, setPin] = useState<0 | 1 | 3 | 7 | -1>(0),
    [notify, bell] = useState(false),
    [comments, allow] = useState(true);
  return (
    <div className="space-y-3">
      <Identity />
      <Textarea
        rows={4}
        maxLength={500}
        value={body}
        onChange={(e) => set(e.target.value)}
        placeholder={tr ? "CineLog adına bir gönderi yaz…" : "Post as CineLog…"}
        aria-label={tr ? "Resmî gönderi" : "Official post"}
      />
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <ChoiceMenu
          aria-label={tr ? "Sabitleme süresi" : "Pin duration"}

          value={pin}
          onValueChange={(choice) => setPin(Number(choice) as typeof pin)}
        >
          <option value={0}>{tr ? "Normal gönderi" : "Regular post"}</option>
          {[1, 3, 7, -1].map((n) => (
            <option key={n} value={n}>
              {tr ? "Sabitle" : "Pin"} ·{" "}
              {n === -1
                ? tr
                  ? "Süresiz"
                  : "Indefinitely"
                : n === 1
                  ? tr
                    ? "24 saat"
                    : "24 hours"
                  : n + (tr ? " gün" : " days")}
            </option>
          ))}
        </ChoiceMenu>
        <label>
          <input
            className="accent-primary"
            type="checkbox"
            checked={notify}
            onChange={(e) => bell(e.target.checked)}
          />{" "}
          {tr ? "Üyelere bildirim gönder" : "Notify members"}
        </label>
        <label>
          <input
            className="accent-primary"
            type="checkbox"
            checked={comments}
            onChange={(e) => allow(e.target.checked)}
          />{" "}
          {tr ? "Yorumlara izin ver" : "Allow comments"}
        </label>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{body.length}/500</span>
        <Confirm
          title={tr ? "CineLog adına paylaş" : "Publish as CineLog"}
          trigger={
            <Button disabled={!body.trim()}>{tr ? "Gönderiyi önizle" : "Preview post"}</Button>
          }
          description={[
            pin !== 0
              ? tr
                ? "Önceki sabitin yerini alır"
                : "Replaces the current pin"
              : tr
                ? "Normal gönderi"
                : "Regular post",
            notify
              ? tr
                ? "Tüm üyelere bildirim"
                : "Notify all"
              : tr
                ? "Bildirim yok"
                : "No notification",
            comments
              ? tr
                ? "Yorumlar açık"
                : "Comments open"
              : tr
                ? "Yorumlar kapalı"
                : "Comments closed",
          ].join(" · ")}
          action={async () => {
            await office({ data: { op: "publish", body: body.trim(), pin, notify, comments } });
            posted();
          }}
        >
          <div className="space-y-3 rounded-xl border bg-background p-4">
            <Identity />
            <p className="whitespace-pre-wrap text-sm">{body.trim()}</p>
          </div>
        </Confirm>
      </div>
    </div>
  );
}
function EmptyTrash({ userId }: { userId: string | null | undefined }) {
  const cache = useQueryClient();
  const tr = useLang().lang === "tr";
  const preview = useQuery({
    queryKey: ["office", userId, "trashPreview"],
    queryFn: async () => (await office({ data: { op: "trashPreview" } })).trash ?? null,
    gcTime: 0,
    retry: 1,
  });
  const snapshot = preview.data;
  if (preview.isError)
    return (
      <Button variant="outline" onClick={() => void preview.refetch()}>
        {tr ? "Çöp kutusunu yeniden say" : "Retry trash count"}
      </Button>
    );
  return (
    <Confirm
      key={snapshot?.version}
      danger
      trigger={
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={!snapshot?.count || preview.isFetching}
        >
          <Trash2 />
          {tr ? "Çöp kutusunu boşalt" : "Empty trash"}
        </Button>
      }
      title={tr ? "Kalıcı olarak sil" : "Delete permanently"}
      description={
        tr
          ? `Çöp kutusundaki ${snapshot?.count ?? 0} öğenin tamamı ve silinen incelemelere bağlı yorumlar kalıcı olarak silinecek. Arama filtresi uygulanmaz. Bu işlem geri alınamaz.`
          : `All ${snapshot?.count ?? 0} items in the trash and comments on deleted reviews will be permanently deleted, regardless of search filters. This cannot be undone.`
      }
      action={async () => {
        if (!snapshot?.count) throw Error("Empty trash");
        try {
          await office({ data: { op: "emptyTrash", version: snapshot.version } });
        } catch (error) {
          toast.error(
            tr
              ? "İşlem tamamlanamadı. Kalan öğeleri kontrol et."
              : "Cleanup incomplete. Check remaining items.",
          );
          await cache.invalidateQueries({ queryKey: ["office", userId] });
          throw error;
        }
      }}
    />
  );
}
function Catalog({ mode }: { mode: CatalogMode }) {
  const tr = useLang().lang === "tr",
    { userId } = useMe();
  const [q, set] = useEntryState("office.q." + mode, ""),
    [term, search] = useState(q.trim());
  useEffect(() => {
    const timer = setTimeout(() => search(q.trim()), 350);
    return () => clearTimeout(timer);
  }, [q]);
  const result = useInfiniteQuery({
    queryKey: ["office", userId, mode, term],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => office({ data: { op: "list", mode, term, offset: pageParam } }),
    getNextPageParam: (p) => p.next ?? undefined,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  useResumePages("office." + mode + "." + term, result);
  const rows = result.data?.pages.flatMap((p) => p.rows) ?? [];
  const { hasNextPage, isFetching, fetchNextPage, isError } = result;
  useEffect(() => {
    if (rows.length === 0 && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [term, rows.length, hasNextPage, isFetching, isError, fetchNextPage]);
  return (
    <div className="space-y-3">
      {mode === "bin" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {tr
              ? "Kaldırılan içerikler 30 gün içinde geri yüklenebilir."
              : "Removed items can be restored for 30 days."}
          </p>
          <EmptyTrash userId={userId} />
        </div>
      )}
      <Input
        maxLength={100}
        type="search"
        placeholder={tr ? "İçerik, kullanıcı veya ID ara" : "Search text, user or ID"}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {rows.map((r) => (
        <article
          key={r.kind + r.ref + r.reply}
          className="space-y-2 rounded-xl border bg-background p-4 text-sm [overflow-wrap:anywhere]"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {r.pinned && <Pin className="size-4 text-primary" />}
            <strong>@{r.username ?? r.author}</strong>
            <OfficialMark id={r.author} />
            {r.reply
              ? tr
                ? "Yanıt"
                : "Reply"
              : r.kind === "post"
                ? tr
                  ? "Gönderi"
                  : "Post"
                : r.kind === "review"
                  ? tr
                    ? "İnceleme"
                    : "Review"
                  : tr
                    ? "Yorum"
                    : "Comment"}{" "}
            · {displayDate(r.removed ?? r.created, tr, "stamp")}
          </div>
          <p className="max-h-52 overflow-auto whitespace-pre-wrap">{r.body}</p>
          <div className="flex flex-wrap items-center gap-2">
            {mode !== "bin" && r.kind === "post" && (
              <Link className="underline" to="/feed" search={{ tab: "post", post: r.ref }}>
                {tr ? "Gönderiyi aç" : "Open post"}
              </Link>
            )}
            {mode !== "bin" && r.kind === "review" && (
              <Link className="underline" to="/review/$id" params={{ id: r.ref }}>
                {tr ? "İncelemeyi aç" : "Open review"}
              </Link>
            )}
            {r.pinned && (
              <Confirm
                title={tr ? "Sabitlemeyi kaldır" : "Unpin"}
                trigger={
                  <Button size="sm" variant="outline">
                    {tr ? "Sabitlemeyi kaldır" : "Unpin"}
                  </Button>
                }
                description={tr ? "Gönderi profilde kalır." : "The post stays on the profile."}
                action={() => community("cl_unpin", { post_in: r.ref })}
              />
            )}
            <Trash
              target={{ kind: r.kind, ref: r.ref, reply: r.reply }}
              {...(mode === "bin" ? { archive: r.path } : {})}
            />
          </div>
        </article>
      ))}
      {isError ? (
        <Button variant="outline" onClick={() => void result.refetch()}>
          {tr ? "Yeniden dene" : "Retry"}
        </Button>
      ) : isFetching ? (
        <CineLoading compact />
      ) : !rows.length && !hasNextPage ? (
        <p className="text-sm text-muted-foreground">{tr ? "Kayıt yok." : "No entries."}</p>
      ) : null}
      {hasNextPage && (
        <Button disabled={isFetching} onClick={() => void fetchNextPage()}>
          {tr ? "Daha fazla" : "More"}
        </Button>
      )}
    </div>
  );
}
export function Office() {
  const tr = useLang().lang === "tr";
  const [tab, go] = useEntryState<CatalogMode | "compose" | "notify">("office.tab", "compose");
  return (
    <ResumeDetails resumeId="office" className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        <FolderSearch className="mr-2 inline size-4" />
        {tr ? "Resmî hesap ve içerik yönetimi" : "Official account & content"}
      </summary>
      <div className="my-4 flex flex-wrap gap-1">
        {(["compose", "notify", "official", "all", "bin"] as const).map((v, i) => (
          <Button size="sm" key={v} variant={v === tab ? "default" : "ghost"} onClick={() => go(v)}>
            {i === 0 && <PenLine />}
            {
              (tr
                ? ["Gönderi yaz", "Bildirim gönder", "@cinelog", "Tüm içerikler", "Çöp kutusu"]
                : ["Compose", "Send notification", "@cinelog", "All content", "Trash"])[i]
            }
          </Button>
        ))}
      </div>
      {tab === "notify" ? (
        <NotificationComposer />
      ) : tab === "compose" ? (
        <Composer posted={() => go("official")} />
      ) : (
        <Catalog key={tab} mode={tab} />
      )}
    </ResumeDetails>
  );
}

function NotificationComposer() {
  const tr = useLang().lang === "tr",
    { userId } = useMe();
  const [body, setBody] = useState("");
  const board = useQuery({
    queryKey: ["bulletins", userId],
    queryFn: () => community("cl_board", undefined),
  });
  const history = board.data?.blocked === false ? (board.data.broadcasts ?? []) : [];
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {tr
          ? "Yalnızca mevcut üyelerin Bildirimler bölümüne gider. Akışta veya profilde paylaşılmaz."
          : "Sent only to current members’ notifications. It won’t appear on the feed or profile."}
      </p>
      <Textarea
        rows={4}
        maxLength={500}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-label={tr ? "Bildirim metni" : "Notification text"}
        placeholder={tr ? "CineLog adına bir bildirim yaz…" : "Write a notification as CineLog…"}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{body.length}/500</span>
        <Confirm
          trigger={
            <Button disabled={!body.trim()}>
              {tr ? "Bildirimi önizle" : "Preview notification"}
            </Button>
          }
          title={tr ? "Bildirimi gönder" : "Send notification"}
          description={
            tr
              ? "Tüm mevcut üyelere CineLog adına uygulama içi bildirim gönderilecek."
              : "All existing members will receive an in-app notification from CineLog."
          }
          action={async () => {
            await community("cl_broadcast", { message_in: null, body_in: body.trim() });
            setBody("");
          }}
        >
          <NotificationCard body={body.trim()} />
        </Confirm>
      </div>
      <h3 className="border-t pt-4 font-display text-lg">
        {tr ? "Gönderilen bildirimler" : "Sent notifications"}
      </h3>
      {board.isError ? (
        <Button variant="outline" onClick={() => void board.refetch()}>
          {tr ? "Tekrar dene" : "Retry"}
        </Button>
      ) : board.isPending ? (
        <CineLoading compact />
      ) : !history.length ? (
        <p className="text-sm text-muted-foreground">
          {tr ? "Henüz bildirim göndermedin." : "No notifications sent yet."}
        </p>
      ) : (
        history.map((item) => (
          <div className="space-y-2" key={item.id}>
            <NotificationCard body={item.body} posted={item.posted} />
            <Confirm
              danger
              trigger={
                <Button variant="outline" size="sm">
                  {tr ? "Geri çek" : "Withdraw"}
                </Button>
              }
              title={tr ? "Bildirimi geri çek" : "Withdraw notification"}
              description={
                tr
                  ? "Bu bildirim tüm üyelerin gelen kutusundan kaldırılacak."
                  : "This will remove the notification for all members."
              }
              action={() => community("cl_broadcast", { message_in: item.id, body_in: "" })}
            >
              <NotificationCard body={item.body} />
            </Confirm>
          </div>
        ))
      )}
    </div>
  );
}
