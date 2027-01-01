import { Poster } from "./poster";
import { ReviewBell } from "./review-bell";
import { SaveList } from "./save-list";
import { CineLoading } from "@/components/cine-loading";
import { ResumeDetails } from "@/components/resume-details";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { OfficialMark } from "./official";
import { ProfileTabs } from "./profile-tabs";
import { Report } from "@/components/report";
import { useExclusions } from "@/hooks/use-exclusions";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { showcaseFilms } from "@/lib/showcase-films";
import { getShowcaseHeader } from "@/lib/text-posts.functions";
import { ProfileTimeline, LikedTimeline } from "./timeline";
import { useChat } from "@/hooks/use-chat";
import { coverRatio } from "@/lib/cover-crop";
import { Reposts } from "@/components/reposts";
import { viewings } from "@/lib/journal";
import { Connections } from "./connections";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useLibrary } from "@/hooks/use-library";
import { Shelf, More, LibraryGrid } from "./journal";
import { Posts } from "./posts";
import { Collections } from "./collections";
import { Saved } from "./inbox";
import { wrapped, together } from "@/lib/journal";
import { reviewPage, personalReplies, watchedHistory, sharedCatalogue } from "@/lib/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { likesAccess, type LikesMode } from "@/lib/text-posts.functions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Globe2, Users, Check, ChevronDown, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { usePendingRequests } from "@/hooks/use-me";
import { FollowButton } from "@/components/follow-button";
import { MemberAvatar } from "@/components/member-avatar";
import { ReviewCard } from "@/components/review-card";
import { EmptyState, ErrorNote, ReviewSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useFollowLinks } from "@/hooks/use-me";
import { answerRequest, filmStats, profileCounts } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import type { Profile } from "@/lib/types";

const panel = "rounded-xl border border-border bg-card p-4 sm:p-5";
const heading = "mb-4 font-display text-xl font-semibold";

export function ProfileView({ profile, me }: { profile: Profile; me: string }) {
  const { t } = useLang();
  const id = profile.user_id;
  const mine = id === me;
  const { prefs, update } = useLibrary();
  const { tr, state, send, local, busy } = useChat();
  const blocked = useExclusions(me).includes(id);
  const muted = prefs.muted.includes(id);
  const links = useFollowLinks();
  const counts = useQuery({ queryKey: ["counts", id, me], queryFn: () => profileCounts(id) });
  const restricted = profile.is_private && !mine;
  const allowed =
    !restricted ||
    (links.isSuccess && links.data.some((l) => l.following_id === id && l.status === "accepted"));
  const fetchShowcase = useServerFn(getShowcaseHeader);
  const showcase = useQuery({
    queryKey: ["profile", "showcase", me, id, "header"],
    refetchInterval: 60000,
    queryFn: () => fetchShowcase({ data: id }),
    enabled: allowed && !blocked,
    staleTime: mine ? 30000 : 0,
    gcTime: mine ? 300000 : 0,
    retry: 1,
  });
  const header = allowed && !blocked && showcase.isSuccess ? showcase.data : null;
  const favorites =
    mine && (prefs.favorites.length || prefs.profileFields?.includes("favorites"))
      ? []
      : (header?.favorites ?? []);
  const lists = header?.lists ?? [];
  const films = useQuery({
    queryKey: ["profile", "showcase", me, id, "films", favorites, lists],
    queryFn: () => showcaseFilms(supabase, { favorites, lists }),
    enabled: !!header && (!!favorites.length || !!lists.length),
    staleTime: 300000,
    gcTime: mine ? 300000 : 0,
    retry: 1,
  });

  if (blocked)
    return (
      <section className={panel}>
        <p>
          {tr
            ? "Bu profile erişilemiyor. Ortak grup mesajları görünür kalır."
            : "Profile unavailable. Shared group messages remain visible."}
        </p>
        {state.data?.settings.blocked.some((m) => m.id === id) && (
          <Button disabled={busy} onClick={() => send("block", { user: id, enabled: false })}>
            {tr ? "Engeli kaldır" : "Unblock"}
          </Button>
        )}
      </section>
    );
  const shared = header
    ? { ...header, favorites: films.data?.favorites ?? [], lists: films.data?.lists ?? [] }
    : null;
  const cover = mine ? prefs.cover || shared?.cover : shared?.cover;
  return (
    <div className="space-y-8">
      <section className={panel + " relative overflow-hidden"}>
        <div className="-mx-5 -mt-5 mb-4">
          {cover ? (
            <img
              alt=""
              className="block w-full object-cover"
              style={{ aspectRatio: coverRatio }}
              src={cover}
              fetchPriority="high"
            />
          ) : (
            <div className="h-28 bg-linear-to-br from-primary/60 via-primary/20 to-background sm:h-36" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <MemberAvatar
            name={profile.display_name}
            src={profile.avatar_url}
            className="size-16 text-xl"
          />
          <div className="min-w-0 flex-[1_1_9rem] [overflow-wrap:anywhere]">
            <h2 className="font-display text-2xl font-semibold">
              {profile.display_name} <OfficialMark id={id} />
            </h2>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              @{profile.username}
              {profile.is_private && (
                <LockKeyhole className="size-4 shrink-0" aria-label={t("Private account")} />
              )}
            </p>
          </div>
          {mine ? (
            <Button asChild variant="outline">
              <Link to="/settings">{t("Edit profile")}</Link>
            </Button>
          ) : (
            <FollowButton name={profile.display_name} targetId={id} size="default" />
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {!mine &&
            !blocked &&
            links.data?.some((l) => l.following_id === id && l.status === "accepted") && (
              <ReviewBell me={me} author={id} />
            )}
          {tr ? "Katılım" : "Joined"} ·{" "}
          {new Date(profile.created_at).toLocaleDateString(tr ? "tr" : "en", {
            month: "long",
            year: "numeric",
          })}
          {!mine && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  update({
                    muted: muted ? prefs.muted.filter((m) => m !== id) : [...prefs.muted, id],
                  })
                }
              >
                {muted ? (tr ? "Sesi aç" : "Unmute") : tr ? "Sessize al" : "Mute"}
              </Button>
              <Report subject={{ kind: "profile", id }} />
              {(state.data || local) && (
                <>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      send("createRoom", { members: [id], group: false, name: "" }, (room) =>
                        location.assign(
                          "/feed?tab=messages" + (room ? "&room=" + encodeURIComponent(room) : ""),
                        ),
                      )
                    }
                  >
                    {tr ? "Mesaj gönder" : "Message"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      send("block", {
                        user: id,
                        enabled: !state.data?.settings.blocked.some((m) => m.id === id),
                      })
                    }
                  >
                    {state.data?.settings.blocked.some((m) => m.id === id)
                      ? tr
                        ? "Engeli kaldır"
                        : "Unblock"
                      : local
                        ? tr
                          ? "Engelle"
                          : "Block"
                        : tr
                          ? "Engelle"
                          : "Block"}
                  </Button>
                </>
              )}
            </>
          )}
        </div>
        {profile.bio && (
          <p className="mt-4 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{profile.bio}</p>
        )}
        <div className="mt-5 flex flex-wrap gap-5 border-t border-border pt-4 text-sm">
          {counts.isError ? (
            <ErrorNote
              message={t("Could not load follower counts.")}
              onRetry={() => void counts.refetch()}
            />
          ) : allowed && !blocked ? (
            <>
              <Connections me={id} kind="followers" total={counts.data?.followers} />
              <Connections me={id} kind="following" total={counts.data?.following} />
            </>
          ) : (
            <>
              <span>
                <strong>{counts.data?.followers ?? "–"}</strong> {t("followers")}
              </span>
              <span>
                <strong>{counts.data?.following ?? "–"}</strong> {t("following")}
              </span>
            </>
          )}
        </div>
      </section>
      {mine && (
        <>
          <Requests me={me} />
          <Shelf
            title={tr ? "Favori filmler" : "Favourite films"}
            items={
              prefs.favorites.length || prefs.profileFields?.includes("favorites")
                ? prefs.favorites
                : (shared?.favorites ?? [])
            }
          />
        </>
      )}
      {header && films.isError && (
        <ErrorNote
          message={tr ? "Filmler yüklenemedi." : "Could not load films."}
          onRetry={() => void films.refetch()}
        />
      )}
      {shared && !mine && (
        <Shelf title={tr ? "Favori filmler" : "Favourite films"} items={shared.favorites} />
      )}
      {shared && !!shared.lists.length && (
        <ResumeDetails resumeId="profile-lists" className="rounded-xl border p-4">
          <summary className="cursor-pointer">
            {tr ? "Paylaşılan listeler" : "Shared lists"} · {shared.lists.length}
          </summary>
          {shared.lists.map((l, i) => (
            <div key={i}>
              {l.films.length ? (
                <>
                  {!mine && <SaveList list={l} author={profile.username} />}
                  <Shelf title={l.name} items={l.films} />
                </>
              ) : (
                <p className="mt-3 break-words">{l.name} · 0</p>
              )}
              {mine && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={prefs.profileFields?.includes("list:" + l.name)}
                  onClick={() => {
                    update((current) => ({
                      showcase: {
                        key: current.showcase?.key ?? crypto.randomUUID(),
                        chosen: (current.showcase?.chosen ?? []).filter(
                          (k) => k !== "list:" + l.name,
                        ),
                      },
                      profileFields: [
                        ...new Set([...(current.profileFields ?? []), "list:" + l.name]),
                      ],
                      pendingShowcase: crypto.randomUUID(),
                      initialProfile: false,
                    }));
                  }}
                >
                  {tr ? "Listeyi gizle" : "Make list private"}
                </Button>
              )}
            </div>
          ))}
        </ResumeDetails>
      )}
      {allowed ? (
        <Activity key={id} id={id} me={me} pins={shared?.pins ?? []} />
      ) : links.isError ? (
        <ErrorNote
          message={t("Could not load who you follow.")}
          onRetry={() => void links.refetch()}
        />
      ) : links.isPending ? (
        <CineLoading compact />
      ) : (
        <EmptyState title={t("Private account")}>
          {t("Follow this member to see their films and reviews.")}
        </EmptyState>
      )}
    </div>
  );
}

function Requests({ me }: { me: string }) {
  const { t } = useLang();
  const requests = usePendingRequests();
  const blocked = useExclusions(me);
  const visible = requests.data?.filter((r) => !blocked.includes(r.profile.user_id));
  const qc = useQueryClient();
  const answer = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      answerRequest(me, id, approve),
    onSuccess: () =>
      Promise.all(
        ["requests", "counts", "suggested"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      ),
    onError: (e) => toast.error(t(e.message)),
  });
  if (requests.isError)
    return (
      <ErrorNote
        message={t("Could not load follow requests.")}
        onRetry={() => void requests.refetch()}
      />
    );
  if (!visible?.length) return null;
  return (
    <section>
      <h2 className={heading}>
        {t("Follow requests")} · {visible.length}
      </h2>
      <ul className="divide-y divide-border">
        {visible.map(({ profile: p }) => (
          <li key={p.user_id} className="flex flex-wrap items-center gap-2 py-3">
            <Link
              className="mr-auto flex min-w-0 items-center gap-2"
              to="/u/$username"
              params={{ username: p.username }}
            >
              <MemberAvatar name={p.display_name} src={p.avatar_url} />
              <span className="truncate">
                {p.display_name} <OfficialMark id={p.user_id} /> · @{p.username}
              </span>
            </Link>
            <Button
              size="sm"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: p.user_id, approve: true })}
            >
              {t("Approve")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: p.user_id, approve: false })}
            >
              {t("Decline")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Statistics({ me }: { me: string }) {
  const { t } = useLang();
  const stats = useQuery({ queryKey: ["stats", "all", me], queryFn: () => filmStats(null) });
  if (stats.isError)
    return (
      <ErrorNote message={t("Could not load your stats.")} onRetry={() => void stats.refetch()} />
    );
  const s = stats.data;
  if (!s) return <CineLoading compact />;
  return (
    <section>
      <h2 className={heading}>{t("Film statistics")}</h2>
      <div className="mb-4 flex flex-wrap gap-6 text-sm">
        {t("Films watched")} · {s.watched}
        <span className="text-gold">
          ★ {t("Average rating")} · {s.avg_rating ?? "–"}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Bars title={t("Films per year")} rows={s.per_year.map((r) => [String(r.year), r.count])} />
        <Bars title={t("Top genres")} rows={s.genres.map((r) => [t(r.genre), r.count])} />
        <Bars
          title={t("Rating distribution")}
          rows={s.ratings.map((r) => [r.rating + " ★", r.count])}
        />
      </div>
    </section>
  );
}
function Bars({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const { t } = useLang();
  return (
    <div className={panel}>
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      {!rows.length && <p className="text-xs text-muted-foreground">{t("No data yet")}</p>}
      {rows.map(([name, count]) => (
        <div key={name} className="mt-3 text-xs">
          <div className="mb-1 flex justify-between gap-2">
            <span>{name}</span>
            {count}
          </div>
          <div className="h-1.5 rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: (100 * count) / max + "%" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Activity({ id, me, pins }: { id: string; me: string; pins: string[] }) {
  const { t, lang } = useLang();
  const tr = lang === "tr";
  const mine = id === me;
  const { prefs } = useLibrary();

  const [tab, setTab] = useEntryState("profile-view.tab." + id, "posts");
  const access = useServerFn(likesAccess);
  const qc = useQueryClient();
  const accessKey = ["profile", "likes-access", me, id];
  const audience = useQuery({
    queryKey: accessKey,
    queryFn: () => access({ data: { owner: id } }),
    gcTime: 0,
    refetchInterval: 20000,
    retry: false,
  });
  const changeAudience = useMutation({
    mutationFn: (mode: LikesMode) => access({ data: { owner: id, mode } }),
    onSuccess: (mode) => {
      qc.setQueryData(accessKey, mode);
      toast.success(tr ? "Beğeni görünürlüğü güncellendi" : "Likes visibility updated");
    },
    onError: () => toast.error(tr ? "Görünürlük güncellenemedi" : "Could not update visibility"),
  });
  const showLikes = mine || !!(audience.isSuccess && audience.data);
  const modes = {
    private: { icon: LockKeyhole, label: tr ? "Gizli" : "Private" },
    followers: { icon: Users, label: tr ? "Takipçiler" : "Followers" },
    public: { icon: Globe2, label: tr ? "Herkese açık" : "Public" },
  };
  const current = modes[audience.data ?? "private"];

  const visiblePins = mine && prefs.pins.length ? prefs.pins : pins;
  const tabs: Record<string, string> = {
    posts: tr ? "Gönderiler" : "Posts",
    reposts: tr ? "Yeniden paylaşımlar" : "Reposts",
    reviews: t("Reviews"),
    films: t("Films watched"),
    ...(mine
      ? {
          replies: tr ? "Yanıtlar" : "Replies",
          lists: tr ? "Listeler" : "Lists",
          stats: tr ? "İstatistikler" : "Statistics",
        }
      : {}),
    ...(showLikes ? { likes: tr ? "Beğeniler" : "Likes" } : {}),
  };
  const reviews = useInfiniteQuery({
    queryKey: ["reviews", "profile", me, id],
    queryFn: ({ pageParam }) => reviewPage({ author: id }, pageParam),
    initialPageParam: 0,
    getNextPageParam: (p, pages) => (p.more ? pages.length : undefined),
    enabled: tab === "reviews",
  });
  const history = useQuery({
    queryKey: ["vault", "history", me, id],
    queryFn: () => watchedHistory(id),
  });
  const [year, setYear] = useEntryState("profile-view.year", new Date().getFullYear());
  const records = mine ? viewings(history.data ?? [], prefs.rewatches) : (history.data ?? []);
  const summary = wrapped(records, year);
  const previous = wrapped(records, year - 1);
  const years = [
    ...new Set([
      new Date().getFullYear(),
      ...records
        .map((e) => Number(e.watchedOn?.slice(0, 4)))
        .filter((y) => Number.isFinite(y) && y > 0),
    ]),
  ].sort((a, b) => b - a);
  const compare = useQuery({
    queryKey: ["vault", "together", me, id],
    queryFn: async () => together(await watchedHistory(me), history.data!, await sharedCatalogue()),
    enabled: !mine && !!history.data,
  });
  const personal = useInfiniteQuery({
    queryKey: ["reviews", "personal", me, tab],
    queryFn: ({ pageParam }) => personalReplies(me, pageParam),
    initialPageParam: 0,
    getNextPageParam: (p, pages) => (p.length > 30 ? pages.length : undefined),
    enabled: mine && tab === "replies",
  });
  return (
    <>
      {history.data && (
        <p className="text-sm text-muted-foreground">
          {t("Films watched")} · {history.data.length}
        </p>
      )}
      {compare.data && (
        <div className={panel}>
          <p>
            {tr ? "Film zevki uyumu" : "Taste match"} ·{" "}
            <strong className="text-gold">
              {compare.data.score === null
                ? "—"
                : (compare.data.score / 100).toLocaleString(lang, { style: "percent" })}
            </strong>{" "}
            · {compare.data.shared} {tr ? "ortak film" : "films in common"}
          </p>
          {!!compare.data.shared && (
            <ResumeDetails
              resumeId={"common-" + id}
              className="my-3 rounded-2xl border bg-background/50 p-3"
            >
              <summary className="cursor-pointer font-semibold">
                {tr ? "Ortak filmleri karşılaştır" : "Compare shared films"} · {compare.data.shared}
              </summary>
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_3rem_3rem] items-center gap-2 text-center text-sm">
                <span className="text-left text-muted-foreground">{tr ? "Film" : "Film"}</span>
                <span>{tr ? "Sen" : "You"}</span>
                <span>{tr ? "O" : "Them"}</span>
              </div>
              <div className="max-h-80 overflow-y-auto overscroll-contain">
                {compare.data.comparisons.map(({ film, mine, theirs }) => (
                  <Link
                    key={film.ref}
                    to="/film/$ref"
                    params={{ ref: film.ref }}
                    className="grid grid-cols-[minmax(0,1fr)_3rem_3rem] items-center gap-2 border-t py-2 text-center text-sm hover:bg-muted"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-left">
                      <Poster
                        className="w-9 shrink-0"
                        filmRef={film.ref}
                        title={film.title}
                        src={film.posterUrl}
                      />
                      <span className="min-w-0 break-words">
                        {film.title} <small className="text-muted-foreground">{film.year}</small>
                      </span>
                    </span>
                    {[mine, theirs].map((rating, i) => (
                      <span key={i} className="text-gold tabular-nums">
                        {rating == null ? "—" : "★ " + rating.toLocaleString(lang)}
                      </span>
                    ))}
                  </Link>
                ))}
              </div>
            </ResumeDetails>
          )}
          <Shelf
            title={tr ? "Birlikte ne izleyelim?" : "Watch together"}
            items={compare.data.picks}
          />
        </div>
      )}
      <ProfileTabs tabs={tabs} tab={tab} select={setTab} tr={tr} />
      {tab === "films" && <LibraryGrid user={id} />}
      {tab === "lists" && mine && <Collections />}
      {tab === "stats" && mine && (
        <>
          <Statistics me={me} />
          <section className="rounded-xl border bg-linear-to-br from-primary/30 via-card to-background p-5">
            <div className="flex flex-wrap justify-between">
              <h2 className={heading}>CineLog Wrapped</h2>
              <ChoiceMenu
                aria-label={t("Year")}
                value={year}
                onValueChange={(choice) => setYear(+choice)}
              >
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </ChoiceMenu>
            </div>
            <p className="my-4 font-display text-3xl">
              {summary.count} {tr ? "izleme" : "viewings"} · {Math.round(summary.minutes / 60)}{" "}
              {tr ? "saat" : "hours"}
            </p>
            {previous.count > 0 && (
              <p className="mb-4 text-sm text-muted-foreground">
                {year - 1} · {previous.count} {tr ? "izleme" : "viewings"} ·{" "}
                {tr ? "Değişim" : "Change"} {summary.count > previous.count ? "+" : ""}
                {summary.count - previous.count} (
                {((summary.count - previous.count) / previous.count).toLocaleString(lang, {
                  style: "percent",
                })}
                )
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                [tr ? "Tür" : "Genre", t(summary.genre)],
                [tr ? "Yönetmen" : "Director", summary.director],
                [tr ? "Oyuncu" : "Actor", summary.actor],
                [
                  tr ? "En aktif ay" : "Most active month",
                  summary.month === "—"
                    ? "—"
                    : new Date(year, +summary.month - 1).toLocaleString(lang, { month: "long" }),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <small className="block text-muted-foreground">{label}</small>
                  {value}
                </div>
              ))}
            </div>
            <p className="my-4 text-sm">
              {summary.unique} {tr ? "farklı film" : "distinct films"} · {summary.activeDays}{" "}
              {tr ? "izleme günü" : "active days"} · {summary.count - summary.unique}{" "}
              {tr ? "aynı yıl içinde tekrar" : "rewatches within the year"}
            </p>
            <h3 className="mb-3 font-medium">{tr ? "Aylık izleme sayısı" : "Monthly viewings"}</h3>
            <ol className="grid grid-cols-6 sm:grid-cols-12 gap-1 mb-6">
              {summary.monthly.map((count, i) => (
                <li key={i} className="text-xs text-center">
                  <div className="h-24 flex items-end justify-center">
                    <span
                      className="bg-primary rounded-t w-4"
                      style={{ height: (count / Math.max(...summary.monthly, 1)) * 100 + "%" }}
                    />
                  </div>
                  <span className="text-muted-foreground block mt-1">
                    {new Date(year, i, 1).toLocaleString(lang, { month: "short" })}
                  </span>
                  {count}
                </li>
              ))}
            </ol>
            <div className="grid gap-3 sm:grid-cols-2">
              <Bars
                title={tr ? "En çok izlenen oyuncular" : "Most watched actors"}
                rows={summary.actors}
              />
              <Bars
                title={tr ? "En çok izlenen yönetmenler" : "Most watched directors"}
                rows={summary.directors}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {tr
                ? "Bu yıl izlenen farklı yapımlar sayılır."
                : "Counts distinct titles viewed this year."}
            </p>
            <Shelf title={t("Top rated")} items={summary.best} />
            <Button
              variant="outline"
              onClick={async () => {
                const text =
                  "CineLog Wrapped " +
                  year +
                  " · " +
                  summary.count +
                  " film · " +
                  summary.best.map((f) => f.title).join(", ");
                try {
                  if (navigator.share) await navigator.share({ text });
                  else window.prompt(tr ? "Kopyala" : "Copy", text);
                } catch {
                  /* cancelled */
                }
              }}
            >
              {tr ? "Paylaş" : "Share"}
            </Button>
          </section>
        </>
      )}
      {tab === "likes" &&
        (showLikes ? (
          <div className="space-y-4">
            {mine && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  {tr
                    ? "Bu ayar yalnızca profilindeki Beğeniler sekmesini kontrol eder. Gönderiyi görenler beğenini görebilir. Gönderi sahibine adınla bildirim gider."
                    : "This controls only the Likes tab on your profile. Anyone who can view a post can see your like. The author gets a notification with your name."}
                </span>
                {audience.isError ? (
                  <Button variant="outline" onClick={() => void audience.refetch()}>
                    {tr ? "Tekrar dene" : "Retry"}
                  </Button>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        disabled={!audience.data || changeAudience.isPending}
                        className="rounded-full"
                      >
                        <current.icon />
                        {current.label}
                        <ChevronDown />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="rounded-xl p-1.5">
                      {(Object.keys(modes) as LikesMode[]).map((k) => {
                        const Icon = modes[k].icon;
                        return (
                          <DropdownMenuItem
                            key={k}
                            className="cursor-pointer gap-2 rounded-lg py-2"
                            onSelect={() => changeAudience.mutate(k)}
                          >
                            <Icon className="size-4" />
                            {modes[k].label}
                            {audience.data === k && (
                              <Check className="ml-auto size-4 text-primary" />
                            )}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )}
            <LikedTimeline owner={id} />
          </div>
        ) : (
          <p>{tr ? "Bu beğenilere erişilemiyor." : "Likes unavailable."}</p>
        ))}
      {mine && tab === "replies" && (
        <div className="space-y-3">
          <Posts key={tab} filter={{ type: tab }} />
          {personal.isError ? (
            <ErrorNote message={t("Could not load reviews.")} />
          ) : !personal.data ? (
            <CineLoading compact />
          ) : personal.data.pages[0]?.length ? (
            personal.data.pages
              .flatMap((p) => p.slice(0, 30))
              .map((item) => (
                <Link
                  className="block rounded-xl border bg-card p-4"
                  key={item.id}
                  to="/review/$id"
                  params={{ id: item.review }}
                >
                  {item.text}
                </Link>
              ))
          ) : (
            <EmptyState
              title={
                tr ? "Film incelemelerinde henüz etkinlik yok" : "No activity on film reviews yet"
              }
            />
          )}
          {personal.hasNextPage && (
            <More
              busy={personal.isFetching}
              failed={personal.isFetchNextPageError}
              load={() => void personal.fetchNextPage()}
            />
          )}
        </div>
      )}
      {tab === "posts" && !!visiblePins.length && (
        <>
          <h2 className={heading}>{tr ? "Sabitlenenler" : "Pinned"}</h2>
          <Saved pins shared={mine && prefs.pins.length ? undefined : visiblePins} />
        </>
      )}
      {tab === "posts" && <ProfileTimeline author={id} pins={visiblePins} />}
      {tab === "reposts" && <Reposts author={id} standalone />}
      {tab === "reviews" && (
        <section className="max-w-3xl space-y-4">
          {reviews.isError && !reviews.data ? (
            <ErrorNote
              message={t("Could not load reviews.")}
              onRetry={() => void reviews.refetch()}
            />
          ) : !reviews.data ? (
            <ReviewSkeleton />
          ) : !reviews.data.pages[0]?.items.length ? (
            <EmptyState title={t("No reviews yet")} />
          ) : (
            reviews.data.pages
              .flatMap((p) => p.items)

              .map((r) => <ReviewCard key={r.id} review={r} />)
          )}
          {reviews.hasNextPage && (
            <More
              busy={reviews.isFetching}
              failed={reviews.isFetchNextPageError}
              load={() => void reviews.fetchNextPage()}
            />
          )}
        </section>
      )}
    </>
  );
}
