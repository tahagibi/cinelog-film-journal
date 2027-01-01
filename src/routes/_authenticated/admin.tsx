import { ManagementReport, DeleteMember } from "@/components/management-report";
import { CineLoading } from "@/components/cine-loading";
import { ResumeDetails } from "@/components/resume-details";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { displayDate } from "@/lib/display-date";
import { OfficialMark } from "@/components/official";
import { Confirm } from "@/components/moderation";
import { BadgeCheck } from "lucide-react";
import { Office } from "@/components/office";
import { AccountControl, AnnouncementControl, Removal } from "@/components/moderation";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import {
  Activity,
  Users,
  Flag,
  Inbox,
  RefreshCw,
  Search,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { Page } from "@/components/app-shell";
import { useOwner } from "@/hooks/use-owner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { community, type Section } from "@/lib/community";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => pageHead("Yönetim", "CineLog"),
  component: OwnerGate,
});
function OwnerGate() {
  const owner = useOwner();
  const tr = useLang().lang === "tr";
  const { userId } = useMe();
  if (owner.isPending) return <CineLoading inline />;
  if (!owner.data || owner.error)
    return (
      <Page title="CineLog">
        <p role="status">
          {owner.error
            ? tr
              ? "Yetki kontrol edilemedi."
              : "Access check failed."
            : tr
              ? "Bu sayfaya erişimin yok."
              : "Access denied."}
        </p>
        <Link className="underline" to="/settings">
          {tr ? "Ayarlara dön" : "Settings"}
        </Link>
      </Page>
    );
  return <Dashboard tr={tr} key={userId} id={userId!} />;
}
function Dashboard({ tr, id }: { tr: boolean; id: string }) {
  const t = (a: string, b: string) => (tr ? a : b);
  const [section, setSection] = useEntryState<Section>("admin.section." + id, "accounts"),
    [page, setPage] = useEntryState("admin.page." + id, 0),
    [query, setQuery] = useEntryState("admin.query." + id, ""),
    [term, setTerm] = useState(query.trim()),
    [filter, setFilter] = useEntryState("admin.filter." + id, "all");
  useEffect(() => {
    if (term === query.trim()) return;
    const handle = setTimeout(() => {
      setTerm(query.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(handle);
  }, [query, term, setPage]);
  function select(key: Section, f = key === "accounts" ? "all" : "open") {
    setSection(key);
    setFilter(f);
    setQuery("");
    setTerm("");
    setPage(0);
  }
  const resultsNav = useRef<HTMLElement>(null);
  function openList(key: Section | "online") {
    if (key === "online") select("accounts", "online");
    else select(key);
    const nav = resultsNav.current;
    nav?.focus({ preventScroll: true });
    nav?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const activeCard =
    term || query
      ? null
      : section === "accounts"
        ? filter === "online"
          ? "online"
          : filter === "all"
            ? "accounts"
            : null
        : filter === "open"
          ? section
          : null;
  const cache = useQueryClient();
  const result = useQuery({
    queryKey: ["console", id, section, term, filter, page],
    queryFn: () =>
      community("cl_console", { section_in: section, term, filter_in: filter, page_in: page }),
    refetchInterval: 30000,
    retry: 1,
    gcTime: 0,
  });
  const update = useMutation({
    mutationFn: ({ ticket, next_state }: { ticket: string; next_state: string }) =>
      community("cl_set_state", { ticket, next_state }),
    onSuccess: async () => {
      if (page && result.data?.items.length === 1 && filter !== "all") setPage(page - 1);
      await cache.invalidateQueries({ queryKey: ["console", id] });
    },
  });
  const data = result.error ? undefined : result.data,
    stats = data?.stats;
  const labels: Record<Section, string> = {
    accounts: t("Hesaplar", "Accounts"),
    reports: t("Şikâyetler", "Reports"),
    feedback: t("Geri bildirimler", "Feedback"),
  };
  const states: Record<string, string> = {
    new: t("Yeni", "New"),
    reviewing: t("İnceleniyor", "Reviewing"),
    resolved: t("Çözüldü", "Resolved"),
  };
  const filters: Record<string, string> =
    section === "accounts"
      ? {
          all: t("Tümü", "All"),
          restricted: t("Kısıtlananlar", "Restricted"),
          online: t("Aktif", "Active"),
          recent: t("Son 24 saatte katılanlar", "Joined in 24h"),
          badged: t("Kırmızı rozetli hesaplar", "Red badge holders"),
          unverified: t("E-postası doğrulanmamış", "Email unverified"),
        }
      : { open: t("Açık", "Open"), ...states, all: t("Tümü", "All") };
  const words: Record<string, string> = {
    review: t("İnceleme", "Review"),
    message: t("Mesaj", "Message"),
    comment: t("Yorum", "Comment"),
    post: t("Gönderi", "Post"),
    profile: t("Profil", "Profile"),
    spam: "Spam",
    abuse: t("Taciz veya kötüye kullanım", "Abuse"),
    privacy: t("Gizlilik", "Privacy"),
    other: t("Diğer", "Other"),
    feedback: t("Öneri", "Feedback"),
    bug: t("Hata bildirimi", "Bug report"),
  };
  const date = (value: string | null) => (value ? displayDate(value, tr, "stamp") : "—");
  const cards = [
    {
      key: "accounts",
      title: t("Toplam hesap", "Accounts"),
      value: stats?.total,
      icon: Users,
      detail: t("doğrulanmış e-posta", "verified emails"),
    },
    {
      key: "online",
      title: t("Şu an aktif", "Active now"),
      value: stats?.online,
      icon: Activity,
      detail: t("Son 2 dakika", "Last 2 minutes"),
    },
    {
      key: "reports",
      title: t("Açık şikâyet", "Open reports"),
      value: stats?.reports,
      icon: Flag,
      detail: t("İncele", "Review"),
    },
    {
      key: "feedback",
      title: t("Açık geri bildirim", "Open feedback"),
      value: stats?.feedback,
      icon: Inbox,
      detail: t("Öneriler ve hatalar", "Ideas & bugs"),
    },
  ] as const;
  return (
    <Page
      title={t("Yönetim paneli", "Admin dashboard")}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void result.refetch();
            void cache.invalidateQueries({ queryKey: ["office", id] });
          }}
          disabled={result.isFetching}
        >
          <RefreshCw className={result.isFetching ? "animate-spin" : ""} />
          {t("Yenile", "Refresh")}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4" />
          {t("Yalnızca yönetici", "Admin only")} · {stats ? date(stats.asOf) : "…"}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {cards.map(({ key, title, value, icon: Icon, detail }) => (
            <button
              key={key}
              type="button"
              aria-controls="admin-results"
              aria-current={activeCard === key ? "true" : undefined}
              onClick={() => openList(key)}
              className="group cursor-pointer rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary aria-current:border-primary aria-current:bg-primary/5 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                <span>{title}</span>
                <Icon className="size-4 shrink-0 group-hover:text-primary" />
              </div>
              <div className="my-2 font-display text-3xl font-bold tabular-nums">
                {value ?? "—"}
              </div>
              <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                {key === "accounts" ? (stats?.verified ?? "—") + " " : ""}
                {detail}
                <ChevronRight className="size-3 shrink-0" />
              </div>
            </button>
          ))}
        </div>
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="font-display text-xl font-semibold">
            {t("Üye hareketleri", "Member activity")}
          </h2>
          <div className="my-4 grid grid-cols-3 gap-3">
            {[
              [t("Son 24 saat", "24 hours"), stats?.day],
              [t("Son 7 gün", "7 days"), stats?.week],
              [t("Son 30 gün", "30 days"), stats?.month],
            ].map(([label, n]) => (
              <div key={label} className="border-l-2 border-primary pl-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <strong className="text-xl">{n ?? "—"}</strong>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              "Ölçüm başladığından beri siteyi ön planda açan farklı hesaplar. Misafirler ve eski örnek profiller sayılmaz.",
              "Unique accounts with a visible tab since tracking began. Guests and sample profiles excluded.",
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t pt-4 text-sm">
            <span>
              {t("Yeni kayıt (24 sa.)", "New (24h)")} · {stats?.newDay ?? "—"}
            </span>
            <span>
              {t("İnceleme", "Reviews")} · {stats?.reviews ?? "—"}
            </span>
            <span>
              {t("Yorum", "Comments")} · {stats?.comments ?? "—"}
            </span>
          </div>
        </section>
        <ManagementReport id={id} />
        <Office />
        <AnnouncementControl id={id} />
        <nav
          id="admin-results"
          aria-label={t("Yönetim listeleri", "Admin lists")}
          ref={resultsNav}
          tabIndex={-1}
          className="scroll-mt-20 lg:scroll-mt-5 flex flex-wrap gap-1 border-b pb-3 focus-visible:outline-primary"
        >
          {(Object.keys(labels) as Section[]).map((k) => (
            <Button
              key={k}
              variant={section === k ? "default" : "ghost"}
              aria-pressed={section === k}
              size="sm"
              onClick={() => select(k)}
            >
              {labels[k]}
            </Button>
          ))}
        </nav>
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 grow basis-56">
            <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              type="search"
              maxLength={100}
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value.replace(/^@/, ""))}
              aria-label={t("Ara", "Search")}
              placeholder={
                section === "accounts"
                  ? t("Ad, kullanıcı adı, e-posta veya ID", "Name, handle, email or ID")
                  : t("Kullanıcı veya içerik ara", "Search members or content")
              }
            />
          </label>
          <ChoiceMenu
            aria-label={t("Filtre", "Filter")}

            value={filter}
            onValueChange={(choice) => {
              setPage(0);
              setFilter(choice);
            }}
          >
            {Object.entries(filters).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </ChoiceMenu>
        </div>
        {result.error || update.error ? (
          <p role="alert">
            {t("İşlem tamamlanamadı. Yenileyip tekrar dene.", "Request failed. Refresh and retry.")}
          </p>
        ) : null}
        {result.isPending ? <CineLoading compact /> : null}
        {data && !data.items.length ? (
          <div
            role="status"
            className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground"
          >
            <Inbox className="mx-auto mb-3 size-6" />
            {term
              ? t("Eşleşen kayıt bulunamadı.", "No matches.")
              : section === "reports" && filter === "open"
                ? t("Açık şikâyet yok.", "No open reports.")
                : section === "feedback" && filter === "open"
                  ? t("Açık geri bildirim yok.", "No open feedback.")
                  : section === "accounts" && filter === "online"
                    ? t(
                        "Son 2 dakikada aktif hesap yok.",
                        "No active accounts in the last 2 minutes.",
                      )
                    : t("Bu filtrede kayıt yok.", "No entries for this filter.")}
          </div>
        ) : null}
        <div className="space-y-3">
          {data?.items.slice(0, 20).map((row) =>
            "email" in row ? (
              <ResumeDetails
                resumeId={"account." + row.id}
                className="rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]"
                key={row.id}
              >
                <summary className="cursor-pointer">
                  <strong>
                    {row.name || row.username || t("Profil bekleniyor", "Pending profile")}{" "}
                    <OfficialMark id={row.id} />
                  </strong>{" "}
                  {row.username && <span className="text-muted-foreground">@{row.username}</span>}{" "}
                  {row.restriction && (
                    <strong className="ml-2 text-xs">{t("Kısıtlı", "Restricted")}</strong>
                  )}
                  {row.online && (
                    <span className="ml-1 text-xs font-semibold">● {t("Aktif", "Online")}</span>
                  )}
                  <div className="mt-1 flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                    <span>{row.email}</span>
                    <span>
                      {row.verified
                        ? t("E-posta doğrulandı", "Email verified")
                        : t("E-posta doğrulanmadı", "Email unverified")}
                    </span>
                  </div>
                </summary>
                <div className="mt-3 space-y-1 border-t pt-3">
                  <p>ID · {row.id}</p>
                  <p>
                    {t("Kayıt", "Joined")} · {date(row.created)}
                  </p>
                  <p>
                    {t("Son giriş", "Last sign-in")} · {date(row.login)}
                  </p>
                  <p>
                    {t("Son etkinlik", "Last activity")} · {date(row.seen)}
                  </p>
                  {row.username && (
                    <Link
                      className="inline-block pt-2 underline"
                      to="/u/$username"
                      params={{ username: row.username }}
                    >
                      {t("Profili aç", "View profile")} ·{" "}
                      {row.private ? t("Gizli", "Private") : t("Açık", "Public")}
                    </Link>
                  )}
                  {row.username && (
                    <div className="pt-3">
                      <Confirm
                        title={
                          row.badged
                            ? t("Rozeti kaldır", "Remove badge")
                            : t("Kırmızı rozet ver", "Grant red badge")
                        }
                        danger={!!row.badged}
                        trigger={
                          <Button size="sm" variant="outline">
                            <BadgeCheck className="size-4 fill-primary text-primary-foreground" />
                            {row.badged
                              ? t("Rozeti kaldır", "Remove badge")
                              : t("Kırmızı rozet ver", "Grant red badge")}
                          </Button>
                        }
                        description={
                          "@" +
                          row.username +
                          " · " +
                          (row.badged
                            ? t(
                                "Kırmızı rozet ve ilgili bildirim kaldırılacak.",
                                "The badge and its notification will be removed.",
                              )
                            : t(
                                "Bu hesaba kırmızı rozet verilecek ve CineLog’dan uygulama içi bildirim gidecek.",
                                "This account will receive a red badge and a notification from CineLog.",
                              ))
                        }
                        action={() =>
                          community("cl_badge", { member_in: row.id, enabled_in: !row.badged })
                        }
                      />
                    </div>
                  )}
                  {row.id !== id && (
                    <>
                      <AccountControl row={row} />
                      <DeleteMember row={row} />
                    </>
                  )}
                </div>
              </ResumeDetails>
            ) : (
              <article
                key={row.id}
                className="space-y-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    {row.kind ? words[row.kind] + " · " + words[row.body] : words[row.category]}
                  </strong>
                  <span className="text-xs text-muted-foreground">{date(row.created)}</span>
                </div>
                <p>
                  {row.reporter ? "@" + row.reporter : t("Silinmiş hesap", "Deleted account")}{" "}
                  {row.kind && (
                    <>
                      {" "}
                      →{" "}
                      {row.target ? (
                        <Link
                          className="underline"
                          to="/u/$username"
                          params={{ username: row.target }}
                        >
                          @{row.target}
                        </Link>
                      ) : (
                        t("Silinmiş profil", "Deleted profile")
                      )}
                    </>
                  )}
                </p>
                {row.kind ? (
                  <div className="text-xs text-muted-foreground">
                    {row.kind === "review" && row.ref ? (
                      <Link className="underline" to="/review/$id" params={{ id: row.ref }}>
                        {t("İncelemeyi aç", "Open review")}
                      </Link>
                    ) : (
                      <>
                        ID · {row.ref}
                        {row.reply ? " / " + row.reply : ""}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{row.body}</p>
                )}
                <ChoiceMenu
                  aria-label={t("Kayıt durumu", "Ticket status")}
                  value={row.state}
                  disabled={update.isPending || !!row.removed_at}
                  onValueChange={(choice) => update.mutate({ ticket: row.id, next_state: choice })}
                >
                  {Object.entries(states).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </ChoiceMenu>
                <Removal row={row} label={words[row.kind || ""] ?? ""} />
              </article>
            ),
          )}
        </div>
        {(page > 0 || (data?.items.length ?? 0) > 20) && (
          <div className="flex items-center justify-between">
            <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
              {t("Önceki", "Previous")}
            </Button>
            {page + 1}
            <Button
              variant="outline"
              disabled={(data?.items.length ?? 0) <= 20}
              onClick={() => setPage(page + 1)}
            >
              {t("Sonraki", "Next")}
            </Button>
          </div>
        )}
      </div>
    </Page>
  );
}
