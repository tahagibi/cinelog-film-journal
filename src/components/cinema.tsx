import { QuickAdd } from "./picks";
import { CineLoading } from "@/components/cine-loading";
import { useEntryState } from "@/hooks/use-entry-state";
import { ChoiceMenu } from "@/components/choice-menu";
import { OfficialMark } from "./official";
import { FilmName } from "@/components/film-name";

import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getArtist, getExtras } from "@/lib/films.functions";
import { distribution } from "@/lib/journal";
import { watchedHistory, audience } from "@/lib/api";
import { useFollowLinks, useMe } from "@/hooks/use-me";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { MemberAvatar } from "./member-avatar";
import { Dialog, DialogTitle, DialogContent, DialogTrigger } from "./ui/dialog";
import { ErrorNote } from "./states";
import { Poster } from "./poster";

type Info = NonNullable<Awaited<ReturnType<typeof getExtras>>["details"]>;
export function Artist({
  id,
  name,
  photo,
  role,
}: {
  id: number;
  name: string;
  photo: string | null;
  role: string;
}) {
  const [open, setOpen] = useEntryState("artist.open." + id + role, false);
  const [sort, setSort] = useEntryState("artist.sort." + id + role, "popular");
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const { userId } = useMe();
  const fetchArtist = useServerFn(getArtist);
  const q = useQuery({
    queryKey: ["artist", id, lang, userId],
    queryFn: () => fetchArtist({ data: { id, language: tr ? "tr-TR" : "en-US" } }),
    enabled: open,
  });
  const person = q.data;
  const items = [...(person?.films ?? [])].sort((a, b) =>
    sort === "rating"
      ? (b.score ?? 0) - (a.score ?? 0)
      : sort === "year"
        ? (b.year ?? 0) - (a.year ?? 0)
        : b.popularity - a.popularity,
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="flex w-full cursor-pointer items-center gap-3 text-left hover:underline">
        <MemberAvatar name={name} src={photo} className="size-12 shrink-0" />
        <span className="min-w-0">
          <strong className="block truncate text-sm">{name}</strong>
          <span className="block truncate text-xs text-muted-foreground">
            {role === "Director" && tr ? "Yönetmen" : role}
          </span>
        </span>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        data-resume={"artist-" + id}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"
      >
        <DialogTitle className="font-display text-2xl">{name}</DialogTitle>
        {q.isError ? (
          <ErrorNote message={t("Search failed.")} onRetry={() => void q.refetch()} />
        ) : q.isPending ? (
          <CineLoading compact />
        ) : !person ? (
          tr ? (
            "Kişi bilgisi alınamadı."
          ) : (
            "Person unavailable."
          )
        ) : (
          <>
            <div className="flex items-start gap-4">
              {person.photo && <img className="w-24 rounded-lg" src={person.photo} alt={name} />}
              <div>
                <p className="mb-2 text-sm text-muted-foreground">
                  {[person.born, person.place].filter(Boolean).join(" · ")}
                </p>
                <p
                  data-resume={"artist-bio-" + id}
                  className="max-h-48 overflow-auto whitespace-pre-line text-sm"
                >
                  {person.bio}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {tr ? "Filmografi" : "Filmography"} · {person.watched.length}/{items.length}{" "}
                {items.length > 0 &&
                  "(" +
                    (person.watched.length / items.length).toLocaleString(lang, {
                      style: "percent",
                    }) +
                    ")"}
              </strong>
              <ChoiceMenu
                aria-label={tr ? "Sırala" : "Sort"}
                value={sort}
                onValueChange={(choice) => setSort(choice)}
              >
                <option value="popular">{t("Popular")}</option>
                <option value="rating">{t("Top rated")}</option>
                <option value="year">{t("Year")}</option>
              </ChoiceMenu>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {items.map((f) => (
                <div key={f.ref} className="group relative min-w-0">
                  <QuickAdd film={f} />
                  <Link
                    to="/film/$ref"
                    params={{ ref: f.ref }}

                    className="min-w-0 text-xs"
                  >
                    <Poster filmRef={f.ref} title={f.title} src={f.posterUrl} />
                    <span className="mt-2 block truncate">
                      <FilmName filmRef={f.ref} title={f.title} />
                    </span>
                    {f.year}{" "}
                    {f.score != null && (
                      <span className="text-gold">
                        ★{" "}
                        {f.score.toLocaleString(lang, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}
                      </span>
                    )}
                    {f.director && <p>{tr ? "Yönetmen" : "Director"}</p>}
                    {person.watched.includes(f.ref) && <p>✓ {t("Watched")}</p>}
                  </Link>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Credits({ info }: { info: Info }) {
  const { userId } = useMe();
  const history = useQuery({
    queryKey: ["vault", "history", userId, userId],
    queryFn: () => watchedHistory(userId!),
    enabled: !!userId && !!info.parts.length,
  });
  const seen = new Set(history.data?.flatMap((entry) => [entry.film.ref, entry.film.tmdbRef]));
  const [remaining, setRemaining] = useEntryState("credits.remaining", false);

  const { lang } = useLang();
  const tr = lang === "tr";
  const names = {
    flatrate: tr ? "Abonelik" : "Subscription",
    rent: tr ? "Kirala" : "Rent",
    buy: tr ? "Satın al" : "Buy",
    ads: tr ? "Reklamlı" : "With ads",
    free: tr ? "Ücretsiz" : "Free",
  };
  return (
    <>
      {!!info.people.length && (
        <section className="my-8">
          <h2 className="mb-4 font-display text-xl font-semibold">
            {tr ? "Yönetmen ve oyuncular" : "Directors and cast"}
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {info.people.map((p, i) => (
              <Artist key={p.id + "-" + i} {...p} />
            ))}
          </div>
        </section>
      )}
      <section className="my-8 rounded-xl border bg-card p-5">
        <h2 className="font-display text-xl font-semibold">
          {tr ? "Nerede izleyebilirim?" : "Where to watch"} · Türkiye
        </h2>
        <div className="my-3 flex flex-wrap gap-4">
          {info.providers.length ? (
            info.providers.map((p) => (
              <a
                key={p.kind + p.name}
                href={info.link}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-sm"
              >
                {p.logo && <img src={p.logo} alt="" className="size-9 rounded-lg" />}
                <span>
                  {p.name}
                  <small className="block text-muted-foreground">{names[p.kind]}</small>
                </span>
              </a>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              {tr ? "Türkiye için platform bilgisi yok." : "No platforms listed for Türkiye."}
            </p>
          )}
        </div>
        <a className="text-xs underline" href={info.link} target="_blank" rel="noreferrer">
          JustWatch · TMDB ↗
        </a>
      </section>
      {!!info.parts.length && (
        <section className="mb-5">
          {history.data && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>
                {info.collection} · {info.collectionOrder.filter((f) => seen.has(f.ref)).length}/
                {info.collectionOrder.length} {tr ? "film izlendi" : "films watched"}
              </span>
              <label>
                <input
                  type="checkbox"
                  checked={remaining}
                  onChange={(e) => setRemaining(e.target.checked)}
                />{" "}
                {tr ? "İzlemediklerim" : "Unwatched only"}
              </label>
            </div>
          )}
          <h2 className="my-4 font-display text-xl font-semibold">
            {tr ? "Seri · Vizyon sırası" : "Collection · Release order"}
          </h2>
          <ol className="space-y-2">
            {info.collectionOrder.map(
              (f, i) =>
                (!remaining || !seen.has(f.ref)) && (
                  <li key={f.ref} className="flex items-center gap-3 rounded-xl border bg-card p-2">
                    <span className="w-7 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">
                      {i + 1}
                    </span>
                    <Link
                      to="/film/$ref"
                      params={{ ref: f.ref }}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <Poster
                        filmRef={f.ref}
                        title={f.title}
                        src={f.posterUrl}
                        className="w-12 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block break-words font-medium">
                          <FilmName filmRef={f.ref} title={f.title} />
                        </span>
                        <small className="block text-muted-foreground">
                          {f.releaseDate ? f.releaseDate : tr ? "Tarih belirsiz" : "Date unknown"}
                        </small>
                        {f.current && (
                          <small className="block text-primary">
                            {tr ? "Bu film" : "Current film"}
                          </small>
                        )}
                        {seen.has(f.ref) && (
                          <small className="block text-muted-foreground">
                            {tr ? "İzlendi" : "Watched"}
                          </small>
                        )}
                      </span>
                    </Link>
                  </li>
                ),
            )}
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            {tr
              ? "Vizyon tarihine göre sıralanır; hikâyenin kronolojisi farklı olabilir."
              : "Sorted by release date; story chronology may differ."}
          </p>
        </section>
      )}
    </>
  );
}
export function Audience({ id, info }: { id: string | null; info: Info | null }) {
  const { lang, t } = useLang();
  const tr = lang === "tr";
  const { userId } = useMe();
  const links = useFollowLinks();
  const q = useQuery({
    queryKey: ["audience", id, userId],
    queryFn: () => audience(id!),
    enabled: !!id && !!userId,
  });
  const rows = q.data ?? [];
  const followed = new Set(
    links.data?.filter((l) => l.status === "accepted").map((l) => l.following_id),
  );
  const friends = rows.filter((r) => r.author && followed.has(r.user_id));
  const myScore = rows.find((r) => r.user_id === userId)?.rating;
  const friendMean = distribution(friends.map((r) => r.rating)).average;
  const { bins, average, count } = distribution(rows.map((r) => r.rating));
  return (
    <section className="mt-6 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-5">
        <div>
          <div className="text-xs text-muted-foreground">
            CineLog · {count} {tr ? "oy" : count === 1 ? "rating" : "ratings"}
          </div>
          <strong className="font-display text-2xl text-gold">
            {id && q.isPending
              ? "…"
              : (average?.toLocaleString(lang, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }) ?? "—")}{" "}
            / 5
          </strong>
        </div>
        {info?.score != null && info.score > 0 && (
          <div>
            <div className="text-xs text-muted-foreground">
              TMDB {info?.votes ? "· " + info.votes.toLocaleString(lang) : ""}
            </div>
            <strong className="font-display text-2xl">
              {info?.score?.toLocaleString(lang, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              }) ?? "—"}{" "}
              / 10
            </strong>
          </div>
        )}
        {friendMean !== null && (
          <div>
            <p className="text-xs text-muted-foreground">
              {tr ? "Takip ettiklerin" : "Your circle"}
            </p>
            <strong className="font-display text-2xl">
              {friendMean.toLocaleString(lang, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{" "}
              / 5
            </strong>
          </div>
        )}{" "}
        {info?.clip && (
          <Button asChild className="ml-auto">
            <a
              target="_blank"
              rel="noreferrer"
              href={"https://www.youtube.com/watch?v=" + info.clip}
            >
              ▶ {tr ? "Fragmanı izle" : "Watch trailer"}
            </a>
          </Button>
        )}
      </div>
      {q.isError ? (
        <ErrorNote
          message={tr ? "Puanlar alınamadı." : "Could not load ratings."}
          onRetry={() => void q.refetch()}
        />
      ) : (
        count > 1 && (
          <figure className="mt-5">
            <figcaption className="text-sm">{t("Rating distribution")}</figcaption>
            <div className="mt-3 flex items-end gap-1">
              {bins.map((n, i) => (
                <div
                  title={
                    (i + 1) / 2 + " ★ · " + n + (tr ? " oy" : n === 1 ? " rating" : " ratings")
                  }
                  className={
                    "flex-1 text-center text-xs " +
                    (myScore === (i + 1) / 2 ? "text-gold font-bold underline" : "")
                  }
                  key={i}
                >
                  <span>{n || ""}</span>
                  <div
                    className="my-1 rounded-t bg-gold"
                    style={{ height: Math.max(1, (42 * n) / Math.max(...bins)) }}
                  />
                  {(i + 1) / 2}
                </div>
              ))}
            </div>
          </figure>
        )
      )}
      {!!friends.length && (
        <div className="mt-5 flex flex-wrap gap-4 border-t pt-4">
          <h3 className="w-full font-medium">
            {tr ? "Takip ettiklerinin puanları" : "Ratings from your circle"}
          </h3>
          {friends.map((r) => (
            <Link
              key={r.user_id}
              className="flex items-center gap-2 text-sm"
              to="/u/$username"
              params={{ username: r.author!.username }}
            >
              <MemberAvatar src={r.author!.avatar_url} name={r.author!.display_name} />
              {r.author!.display_name} <OfficialMark id={r.user_id} />{" "}
              <span className="text-gold">★ {r.rating}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
