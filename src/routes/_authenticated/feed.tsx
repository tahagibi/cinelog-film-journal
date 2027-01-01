import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { useOfficialBoard } from "@/hooks/use-board";
import { Bulletins } from "@/components/bulletins";
import { FilmName } from "@/components/film-name";
import type { Entry } from "@/lib/timeline";
import { useTimeline } from "@/hooks/use-timeline";
import { Timeline } from "@/components/timeline";
import { useRef } from "react";
import { Goal } from "@/components/diary";
import { QuickAdd, PickOptions, RefreshPicks } from "@/components/picks";
import { rotatePicks } from "@/lib/journal";
import { weeklyFilms, watchedHistory } from "@/lib/api";
import { MessagePage } from "@/components/message-page";
import { Notifications, Saved } from "@/components/inbox";
import { Page } from "@/components/app-shell";
import { Compose, PostCard, Posts } from "@/components/posts";
import { SearchButton } from "@/components/search";

import { useLibrary } from "@/hooks/use-library";

import { useLang } from "@/lib/i18n";
import { People } from "@/components/people";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { Poster } from "@/components/poster";

import { EmptyState, ErrorNote, PosterRowSkeleton } from "@/components/states";
import { Stars } from "@/components/stars";
import { useFollowLinks, useMe } from "@/hooks/use-me";
import { reviewPage, filmStats, listWatched, trendingReviews } from "@/lib/api";
import { getRecommendations, searchFilms } from "@/lib/films.functions";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/feed")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; room?: string; post?: string } => {
    const tab = s["tab"];
    if (
      tab === "post" &&
      typeof s["post"] === "string" &&
      /^[a-f0-9-]{36}_[a-f0-9-]{36}$/i.test(s["post"])
    )
      return { tab, post: s["post"] };
    return tab === "messages" && typeof s["room"] === "string"
      ? { tab, room: s["room"] }
      : typeof tab === "string"
        ? { tab }
        : {};
  },
  head: () => pageHead("Feed", "Reviews from the people you follow and films picked for you."),
  component: Feed,
});

const ROW = "grid grid-cols-[repeat(auto-fit,minmax(min(94px,100%),1fr))] gap-3";

function Feed() {
  const { tab, room, post } = Route.useSearch();
  const tr = useLang().lang === "tr";
  if (post)
    return (
      <Page title={tr ? "Gönderi" : "Post"}>
        <Posts key={post} filter={{ id: post, open: "yes" }} />
      </Page>
    );
  if (tab === "saved")
    return (
      <Page title={tr ? "Kaydedilenler" : "Bookmarks"}>
        <Saved />
      </Page>
    );
  if (tab === "notifications")
    return (
      <Page title={tr ? "Bildirimler" : "Notifications"}>
        <Notifications />
      </Page>
    );
  if (tab === "messages") return <MessagePage room={room ?? ""} />;
  return <Stream />;
}
function Stream() {
  const { t, lang } = useLang();
  const explore = Route.useSearch().tab === "explore";
  const { userId } = useMe();
  const links = useFollowLinks();
  const recsFn = useServerFn(getRecommendations);
  const recs = useQuery({
    queryKey: ["recs", 24, userId],
    queryFn: () => recsFn({ data: { limit: 24 } }),
    enabled: !!userId,
  });
  const ids = [
    ...(links.data ?? []).filter((l) => l.status === "accepted").map((l) => l.following_id),
    userId ?? "",
  ];
  const { prefs } = useLibrary();
  const [offset, setOffset] = useEntryState("feed.offset", 0);
  const picks = rotatePicks(recs.data?.items ?? [], prefs.dismissed, offset, 6);
  const history = useQuery({
    queryKey: ["vault", "history", userId, userId],
    queryFn: () => watchedHistory(userId!),
    enabled: !!userId,
  });
  const browse = useServerFn(searchFilms);
  const rising = useQuery({
    queryKey: ["reviews", "weekly", userId],
    queryFn: weeklyFilms,
    enabled: !!userId,
    staleTime: 300000,
  });
  const hot = useQuery({
    queryKey: ["discovery", "weekly", userId, lang],
    queryFn: () =>
      browse({
        data: { category: "Trending", language: lang === "tr" ? "tr-TR" : "en-US", page: 1, q: "" },
      }),
    enabled: !!userId,
  });
  const stream = explore ? "explore" : "circle";
  const board = useOfficialBoard();
  const timeline = useTimeline({ stream, ids, ready: explore || links.isSuccess });
  const { entries, tr, list, text, reposts, sources, waiting, load, shares } = timeline;
  // Load separately when the global pin falls outside the current feed page.
  const pinId = board?.pinned;
  const inFeed = pinId ? entries.find((item) => item.post?.id === pinId)?.post : null;
  const pin = useQuery({
    queryKey: ["text-posts", userId, "feed-pin", pinId],
    enabled: !!userId && !!pinId && !inFeed,
    queryFn: async () => (await load({ data: { id: pinId!, offset: 0 } })).items[0] ?? null,
    staleTime: 15000,
    retry: 1,
  });
  const pinnedPost = inFeed ?? pin.data;
  const showPin =
    pinnedPost &&
    !prefs.muted.includes(pinnedPost.author.id) &&
    !prefs.hiddenReviews.includes(pinnedPost.id);
  const fresh = useQuery({
    queryKey: ["stream-updates", userId, stream, ids.join(",")],
    enabled: !waiting,
    refetchInterval: 60000,
    retry: false,
    queryFn: async () => {
      const [reviews, posts, shared] = await Promise.all([
        reviewPage(explore ? {} : { circle: ids }, 0),
        load({ data: { stream, offset: 0 } }),
        shares({ data: { stream, offset: 0 } }),
      ]);
      return [reviews.items[0]?.createdAt, posts.items[0]?.created, shared.items[0]?.created];
    },
  });
  const current = [
    list.data?.pages[0]?.items[0]?.createdAt,
    text.data?.pages[0]?.items[0]?.created,
    reposts.data?.pages[0]?.items[0]?.created,
  ];
  const hasUpdates = fresh.data?.some(
    (date, i) => date && Date.parse(date) > Date.parse(current[i] ?? "1970-01-01"),
  );
  const [rank, setRank] = useEntryState("feed.rank", "personal"),
    [followingRank, setFollowingRank] = useEntryState("feed.followingRank", "latest");
  const order = explore ? rank : followingRank;
  const touch = useRef<number | null>(null);
  const fetching = sources.some((q) => q.isFetching);
  function refresh() {
    if (!fetching) {
      sources.forEach((q) => void q.refetch());
      void fresh.refetch();
    }
  }

  const trending = useQuery({
    queryKey: ["reviews", "trending", userId],
    queryFn: () => trendingReviews(5),
    enabled: !!userId && explore,
  });
  const year = new Date().getFullYear();
  const stats = useQuery({
    queryKey: ["stats", year, userId],
    queryFn: () => filmStats(year),
    enabled: !!userId,
  });
  const vault = useQuery({
    queryKey: ["vault", "recent", userId],
    queryFn: () => listWatched(userId!, 4),
    enabled: !!userId,
  });
  if (order === "popular") {
    const popularity = ({ review: r, post: p }: Entry) =>
      r ? r.likeCount + r.commentCount : p!.likes + (p!.replyCount ?? 0);
    entries.sort((a, b) => popularity(b) - popularity(a));
  }
  if (explore && order === "personal") {
    const favourites = new Set(prefs.favorites.map((f) => f.ref));
    const similar = new Set(recs.data?.items.map((f) => f.ref));
    const rated = new Set(history.data?.filter((e) => (e.rating ?? 0) >= 4).map((e) => e.film.ref));
    const authors = new Map<string, number>();
    for (const { review: r, post: p } of entries) {
      const id = r?.userId ?? p!.author.id;
      if (r?.likedByMe || p?.liked || prefs.saved.includes(r?.id ?? "post:" + p!.id))
        authors.set(id, (authors.get(id) ?? 0) + 1);
    }
    const affinity = ({ review: r, post: p }: Entry) => {
      const id = r?.userId ?? p!.author.id;
      return (
        Math.min(3, authors.get(id) ?? 0) +
        Number(ids.includes(id)) +
        (r
          ? Number(favourites.has(r.filmId)) * 4 +
            Number(similar.has(r.filmId)) * 3 +
            Number(rated.has(r.filmId)) * 2 +
            Number(trending.data?.some((v) => v.id === r.id)) * 2
          : Number(p!.likes > 0) + Number((p!.replyCount ?? 0) > 0))
      );
    };
    for (let i = 0; i < entries.length; i += 30) {
      const chunk = entries.slice(i, i + 30).sort((a, b) => affinity(b) - affinity(a));
      entries.splice(i, chunk.length, ...chunk);
    }
  }
  const tab = (active: boolean) =>
    cn(
      "rounded-sm border-b-2 pb-1 font-display text-xl font-semibold",
      active ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="mx-auto max-w-[1160px] xl:grid xl:grid-cols-[minmax(0,1fr)_320px]">
      <div
        onTouchStart={(e) => {
          touch.current =
            window.scrollY <= 0 &&
            e.touches.length === 1 &&
            !(e.target as Element).closest("input,textarea,button,select")
              ? e.touches[0]!.clientY
              : null;
        }}
        onTouchEnd={(e) => {
          if (
            touch.current !== null &&
            window.scrollY <= 0 &&
            (e.changedTouches[0]?.clientY ?? 0) - touch.current > 105
          )
            refresh();
          touch.current = null;
        }}
        className="min-w-0 mx-auto w-full max-w-[840px] px-4 pb-10 pt-6 sm:px-10 lg:pt-[38px]"
      >
        <h1 className="mb-4 font-display text-2xl font-semibold">
          {lang === "tr" ? "Ana sayfa" : "Home"}
        </h1>
        <Bulletins />
        <Compose />
        <Link
          to="/feed"
          hash="compose"
          aria-label={lang === "tr" ? "Gönderi oluştur" : "Create post"}
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-20 grid size-12 place-items-center rounded-full bg-primary text-2xl text-primary-foreground shadow-lg lg:hidden"
          onClick={() =>
            requestAnimationFrame(() =>
              document.querySelector<HTMLTextAreaElement>("#compose textarea")?.focus(),
            )
          }
        >
          +
        </Link>
        <nav aria-label={t("Feed")} className="mt-6 flex flex-wrap gap-6">
          <Link to="/feed" className={tab(!explore)} aria-current={explore ? undefined : "page"}>
            {lang === "tr" ? "Takip ettiklerin" : "Following"}
          </Link>
          <Link
            to="/feed"
            search={{ tab: "explore" }}
            className={tab(explore)}
            aria-current={explore ? "page" : undefined}
          >
            {tr ? "Topluluk" : "Community"}
          </Link>
        </nav>
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <ChoiceMenu
              aria-label={tr ? "Sıralama" : "Order"}
              value={order}
              onValueChange={(choice) => (explore ? setRank : setFollowingRank)(choice)}
            >
              {explore && <option value="personal">{tr ? "Önerilen" : "Recommended"}</option>}
              <option value="latest">{tr ? "En yeniler" : "Latest"}</option>
              <option value="popular">{tr ? "Popüler" : "Popular"}</option>
            </ChoiceMenu>
            <button
              className="p-2 text-sm text-muted-foreground hover:text-foreground"
              disabled={fetching}
              onClick={refresh}
            >
              {fetching ? (tr ? "Yükleniyor…" : "Loading…") : tr ? "↻ Yenile" : "↻ Refresh"}
            </button>
          </div>
          {hasUpdates && (
            <button
              className="sticky top-16 z-10 mx-auto block rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground"
              disabled={sources.some((q) => q.isFetching)}
              onClick={() => {
                sources.forEach((q) => void q.refetch());
                window.scrollTo({ top: 0 });
              }}
            >
              {tr ? "Yeni gönderileri göster" : "Show new posts"}
            </button>
          )}
          {showPin && <PostCard key={pinnedPost.id} post={pinnedPost} feedPin />}
          {!explore && links.isError ? (
            <ErrorNote
              message={t("Could not load who you follow.")}
              onRetry={() => void links.refetch()}
            />
          ) : (
            <Timeline
              timeline={{
                ...timeline,
                entries: showPin
                  ? entries.filter((item) => item.post?.id !== pinnedPost.id)
                  : entries,
              }}
              empty={
                showPin ? null : (
                  <EmptyState
                    title={
                      explore
                        ? tr
                          ? "Henüz gönderi yok"
                          : "No posts yet"
                        : t("Your circle is quiet")
                    }
                    action={
                      !explore ? (
                        <>
                          <People />
                          <Link to="/feed" search={{ tab: "explore" }} className="underline">
                            {tr ? "Topluluk akışına git" : "Open Community"}
                          </Link>
                        </>
                      ) : undefined
                    }
                  />
                )
              }
            />
          )}
        </div>
      </div>
      <aside
        className="border-border px-4 pb-10 sm:px-10 xl:min-h-screen xl:border-l xl:px-7 xl:pt-[34px]"
        aria-label={t("Your year in film")}
      >
        <div className="mb-6 hidden lg:block">
          <SearchButton />
        </div>
        <h2 className="font-display text-lg font-semibold">{t("Your year in film")}</h2>
        {history.data && <Goal rows={history.data} year={year} />}
        <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-primary px-4 py-3 text-primary-foreground">
          <div className="font-display text-[32px] font-bold leading-none">
            {stats.data?.watched ?? "–"}
          </div>
          <div className="text-sm">{t("films watched")}</div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-[14px] border border-border bg-card p-4">
            <div className="font-display text-[22px] font-semibold text-gold">
              {stats.data?.avg_rating != null
                ? Number(stats.data.avg_rating).toLocaleString(lang, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })
                : "–"}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">{t("avg rating")}</div>
          </div>
          <div className="min-w-0 rounded-[14px] border border-border bg-card p-4">
            <div className="truncate font-display text-[19px] font-semibold">
              {t(stats.data?.genres[0]?.genre ?? "–")}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">{t("top genre")}</div>
          </div>
        </div>
        <h3 className="mt-9 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          {t("Recently watched")}
        </h3>
        {vault.data && vault.data.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t("Nothing logged yet.")}</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {(vault.data ?? []).slice(0, 4).map((e) => (
              <li key={e.film.ref}>
                <Link
                  to="/film/$ref"
                  params={{ ref: e.film.ref }}
                  className="flex items-center gap-3 rounded-sm"
                >
                  <Poster
                    filmRef={e.film.ref}
                    src={e.film.posterUrl}
                    title={e.film.title}
                    glow={false}
                    className="w-9 shrink-0 rounded-[4px]"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium">
                      <FilmName filmRef={e.film.ref} title={e.film.title} />
                    </span>
                    {e.rating !== null ? <Stars value={e.rating} className="mt-1 text-xs" /> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <h2 className="font-display mt-8 text-xl font-semibold leading-tight">
          {lang === "tr" ? "Bu gece" : t("For you")}{" "}
          <em className="italic">{lang === "tr" ? "sana özel" : "tonight"}</em>
        </h2>
        <div className="mt-5">
          <RefreshPicks
            reload={() => {
              setOffset((n) => n + 3);
              void recs.refetch();
            }}
          />
          {recs.isError ? (
            <ErrorNote
              message={t("Your picks could not be loaded.")}
              onRetry={() => void recs.refetch()}
            />
          ) : !recs.data ? (
            <PosterRowSkeleton count={6} className={ROW} />
          ) : picks.length === 0 ? (
            <EmptyState title={t("No picks yet")}>
              {t("Rate a few films four stars or higher and your picks appear here.")}
            </EmptyState>
          ) : (
            <ul className={ROW}>
              {picks.map((f, i) => (
                <li key={f.ref} className="relative group min-w-0">
                  <QuickAdd film={f} />
                  <Link to="/film/$ref" params={{ ref: f.ref }} className="block rounded-[10px]">
                    <div className="relative">
                      <Poster filmRef={f.ref} src={f.posterUrl} title={f.title} priority />
                      {f.match !== null ? (
                        <span
                          className={cn(
                            "absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            i === 0 ? "bg-primary text-primary-foreground" : "bg-background/80",
                          )}
                        >
                          {f.match}%<span className="sr-only"> {t("match")}</span>
                        </span>
                      ) : null}
                    </div>
                    <span
                      title={f.title}
                      className="mt-2.5 block truncate break-words text-[13px] leading-[18px] font-medium"
                    >
                      <FilmName filmRef={f.ref} title={f.title} />
                    </span>
                  </Link>
                  <PickOptions film={f} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="my-7">
          <People />
        </div>
        <h2 className="mb-3 font-display text-xl font-semibold">{t("Trending")}</h2>
        {hot.data?.results.slice(0, 5).map((f, i) => (
          <Link
            to="/film/$ref"
            params={{ ref: f.ref }}
            key={f.ref}
            className="flex gap-3 border-b py-3 text-sm"
          >
            <span className="font-display text-gold">{i + 1}</span>
            <FilmName filmRef={f.ref} title={f.title} />
          </Link>
        ))}
        {!!rising.data?.length && (
          <section className="mt-6">
            <h2 className="font-display text-xl">
              {lang === "tr" ? "Bu hafta yükselenler" : "Rising this week"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {lang === "tr"
                ? "Önceki haftaya göre ek inceleme"
                : "Additional reviews vs. previous week"}
            </p>
            {rising.data.map((f) => (
              <Link
                key={f.id}
                to="/film/$ref"
                params={{ ref: f.id }}
                className="flex justify-between gap-2 border-b py-3 text-sm"
              >
                <span>
                  <FilmName filmRef={f.id} title={f.title} />
                </span>
                <strong className="text-gold">+{f.delta}</strong>
              </Link>
            ))}
          </section>
        )}
      </aside>
    </div>
  );
}
