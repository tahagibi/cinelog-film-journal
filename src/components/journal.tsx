import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useLang } from "@/lib/i18n";
import { libraryPage } from "@/lib/api";
import { pageNumbers, size } from "@/lib/journal";
import { Button } from "./ui/button";
import { Poster } from "./poster";
import { Stars } from "./stars";
import { EmptyState, ErrorNote, POSTER_GRID, PosterRowSkeleton } from "./states";
import type { FilmLite } from "@/lib/types";

export function More({ load, busy, failed }: { load: () => void; busy: boolean; failed: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { t } = useLang();
  useEffect(() => {
    const el = ref.current;
    if (!el || busy || failed || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [load, busy, failed]);
  return (
    <Button
      ref={ref}
      variant="outline"
      className="mx-auto my-4 flex"
      disabled={busy}
      onClick={load}
    >
      {t(failed ? "Try again" : busy ? "Loading" : "Load more")}
    </Button>
  );
}

export function Pager({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (n: number) => void;
}) {
  const { lang } = useLang();
  const nums = pageNumbers(page, count);
  return (
    <nav className="my-5 flex flex-wrap items-center justify-center gap-1 text-sm">
      <span className="mr-auto text-muted-foreground">
        {count} {lang === "tr" ? "film" : "films"}
      </span>
      <Button
        variant="ghost"
        aria-label={lang === "tr" ? "Önceki" : "Previous"}
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        ‹
      </Button>
      {nums.map((n, i) => (
        <span key={n}>
          {i > 0 && n - nums[i - 1]! > 1 ? " … " : ""}
          <Button
            size="sm"
            aria-current={n === page ? "page" : undefined}
            variant={page === n ? "default" : "ghost"}
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        </span>
      ))}
      <Button
        variant="ghost"
        aria-label={lang === "tr" ? "Sonraki" : "Next"}
        disabled={page * size >= count}
        onClick={() => onChange(page + 1)}
      >
        ›
      </Button>
    </nav>
  );
}
export function LibraryGrid({ user, watchlist = false }: { user: string; watchlist?: boolean }) {
  const { t } = useLang();
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: [watchlist ? "watchlist" : "vault", "paged", user, page],
    queryFn: () => libraryPage(user, watchlist, page),
  });
  const count = q.data?.count;
  useEffect(() => {
    if (count !== undefined && page > 1 && (page - 1) * size >= count)
      setPage(Math.max(1, Math.ceil(count / size)));
  }, [count, page]);
  const pager = (
    <Pager
      page={page}
      count={count ?? 0}
      onChange={(n) => {
        setPage(n);
        top.current?.scrollIntoView({ block: "start" });
      }}
    />
  );
  return (
    <div ref={top} className="scroll-mt-16">
      {q.isError ? (
        <ErrorNote message={t("Could not load these films.")} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <PosterRowSkeleton count={6} className={POSTER_GRID} />
      ) : !count ? (
        <EmptyState title={t(watchlist ? "Nothing on your watchlist" : "Nothing logged yet.")} />
      ) : (
        <>
          {pager}
          <ul className={POSTER_GRID}>
            {q.data.items.map(({ film, rating }) => (
              <li key={film.ref} className="min-w-0">
                <Link to="/film/$ref" params={{ ref: film.ref }}>
                  <Poster title={film.title} src={film.posterUrl} />
                  <span className="mt-2 block truncate text-sm">{film.title}</span>
                  {rating !== null && <Stars value={rating} className="text-xs" />}
                </Link>
              </li>
            ))}
          </ul>
          {count > size && pager}
        </>
      )}
    </div>
  );
}
export function Shelf({ title, items }: { title: string; items: FilmLite[] }) {
  if (!items.length) return null;
  return (
    <section className="my-8 min-w-0">
      <h2 className="mb-4 font-display text-xl font-semibold">{title}</h2>
      <ul className="flex snap-x gap-4 overflow-x-auto pb-3">
        {items.map((f) => (
          <li key={f.ref} className="w-28 shrink-0 snap-start sm:w-36">
            <Link to="/film/$ref" params={{ ref: f.ref }}>
              <Poster title={f.title} src={f.posterUrl} />
              <span className="mt-2 block truncate text-sm">{f.title}</span>
              <span className="text-xs text-muted-foreground">{f.year}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
