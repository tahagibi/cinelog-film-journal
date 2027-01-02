import { publicResponse, roundTrip } from "./probes.server";
import type { DetachedItem, WindowStats } from "./system-health";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayOnly, reminderDay } from "./release-reminders";
import { movieDetails, releaseDetails, searchMovies } from "./tmdb.server";
import {
  type HealthCheck,
  type HealthId,
  type HealthStatus,
  type SystemHealth,
  type HealthHistory,
} from "./system-health";

const buckets = {
  chat: "cinelog-private-chats-v1",
  posts: "cinelog-text-v1",
  media: "cinelog-post-media-v1",
};

type Meta = {
  rls: boolean;
  diagnostic_private: boolean;
  db_bytes: number;
  storage_bytes: number;
  storage_objects: number;
};
const deadline = 8500;
async function timed<T>(run: () => Promise<T>, timeout = deadline): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(run),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error("Health check timed out")), timeout);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
export async function measure(
  id: HealthId,
  run: () => Promise<boolean | null>,
  partial = false,
): Promise<HealthCheck> {
  const start = performance.now();
  let status: HealthStatus;
  try {
    const result = await timed(run);
    status = result === null ? "unknown" : result ? (partial ? "limited" : "ok") : "failed";
  } catch {
    status = "failed";
  }
  return { id, status, ms: Math.round(performance.now() - start) };
}
async function configuration() {
  const key = process.env["TMDB_API_KEY"];
  if (!key) return false;
  const url = new URL("https://api.themoviedb.org/3/configuration");
  const headers: Record<string, string> = {};
  if (key.startsWith("eyJ")) headers["authorization"] = "Bearer " + key;
  else url.searchParams.set("api_key", key);
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(4000),
    redirect: "error",
  });
  if (!response.ok) return false;
  const config = await response.json();
  return (
    typeof config?.images?.secure_base_url === "string" &&
    config.images.secure_base_url.startsWith("https://")
  );
}
export async function collectHealth(
  db: SupabaseClient,
  service: SupabaseClient,
  actor: string,
  detached: () => Promise<{ paths: string[]; version: string; items?: DetachedItem[] }>,
  extended = false,
): Promise<SystemHealth> {
  let queued: number | null = null;
  let orphan: { paths: string[]; version: string; items?: DetachedItem[] } | null = null;
  let meta: Meta | null = null;
  const checked = new Date().toISOString();
  // Shared probes avoid extra storage and TMDB requests. No private object is downloaded.
  const bucket = (name: string) =>
    timed(async () => {
      const b = await service.storage.getBucket(name);
      if (b.error) return false;
      return b.data?.public === false;
    }).catch(() => false);
  const bucketResults = Object.fromEntries(
    Object.entries(buckets).map(([k, v]) => [k, bucket(v)]),
  ) as Record<keyof typeof buckets, Promise<boolean>>;
  const list = async (key: keyof typeof buckets, path: string) => {
    if (!(await bucketResults[key])) return false;
    const result = await service.storage.from(buckets[key]).list(path, { limit: 1 });
    return !result.error && Array.isArray(result.data);
  };
  const read = async (table: string, member?: string) => {
    let q = db.from(table).select("*", { head: true }).limit(1);
    if (member) q = q.eq(table === "movie_release_reminders" ? "member" : "user_id", member);
    const result = await q;
    return !result.error && result.status >= 200 && result.status < 300;
  };
  const metadata = timed(async () => {
    const r = await service.rpc("cl_health_meta");
    if (r.error || !r.data) throw Error("Health metadata unavailable");
    return r.data as Meta;
  }).catch(() => null);
  const probe = (key: keyof typeof buckets) =>
    timed(
      async () => !!(await bucketResults[key]) && roundTrip(service, buckets[key], key === "media"),
    ).catch(() => false);
  const copies = extended ? Promise.all([probe("chat"), probe("posts"), probe("media")]) : null;
  const checks = await Promise.all([
    extended
      ? measure("runtime", publicResponse)
      : Promise.resolve<HealthCheck>({ id: "runtime", status: "limited", ms: null }),
    measure("database", async () => {
      const r = await db.rpc("cl_management", { view_in: "health", step_in: "day", offset_in: 0 });
      if (r.error || typeof r.data?.queued !== "number") return false;
      queued = r.data.queued;
      return true;
    }),
    measure("write", async () => {
      const r = await service.rpc("cl_health_write");
      return !r.error && r.data === true;
    }),
    measure(
      "auth",
      async () => {
        const r = await service.auth.admin.getUserById(actor);
        return !r.error && r.data.user?.id === actor;
      },
      true,
    ),
    measure(
      "security",
      async () => {
        meta = await metadata;
        if (!meta || typeof meta.rls !== "boolean" || typeof meta.diagnostic_private !== "boolean")
          return null;
        return meta.rls && meta.diagnostic_private;
      },
      true,
    ),
    measure(
      "storage",
      async () =>
        (await Promise.all(Object.values(bucketResults))).every(Boolean) &&
        (!copies || (await copies).every(Boolean)),
      !extended,
    ),
    measure("chat", () => list("chat", "inbox/" + actor), true),
    measure(
      "notifications",
      async () => {
        const r = await db.rpc("cl_review_alerts").limit(1);
        return !r.error && Array.isArray(r.data);
      },
      true,
    ),
    measure("posts", async () => (await list("posts", "posts")) && (await read("reviews")), true),
    measure(
      "media",
      async () => (await list("media", "profile")) && (!copies || (await copies)[2] === true),
      !extended,
    ),
    measure("sync", () => list("chat", "library/" + actor), true),
    measure("tmdb", configuration),
    measure("catalogue", async () => {
      const [search, detail] = await Promise.all([
        searchMovies("Finding Nemo", "Popular", 1, "en-US"),
        movieDetails(12),
      ]);
      return search.results.some((r) => r.ref === "tmdb-12") && detail.source_id === "12";
    }),
    measure(
      "reminders",
      async () => {
        if (!(await read("movie_release_reminders", actor))) return false;
        const row = await releaseDetails(12);
        if (!row.title?.trim()) return false;
        if (row.release_on === null) return null;
        return (
          dayOnly(row.release_on) === row.release_on && reminderDay(row.release_on, 1) !== null
        );
      },
      true,
    ),
    measure(
      "sessions",
      async () => {
        const { data, error } = await db.rpc("cl_my_sessions");
        return (
          !error &&
          Array.isArray(data) &&
          data.filter((row) => row?.is_current === true).length === 1
        );
      },
      true,
    ),
    measure("library", () => read("user_films", actor), true),
    measure("notes", () => read("film_notes", actor), true),
    measure(
      "discussion",
      async () =>
        (await Promise.all([read("review_comments", actor), read("review_likes", actor)])).every(
          Boolean,
        ),
      true,
    ),
    timed(detached).then(
      (value) => {
        orphan = value;
      },
      () => {},
    ),
  ]).then((results) => results.slice(0, -1) as HealthCheck[]);
  const failed = checks.filter((c) => c.status === "failed").length;
  let history: HealthHistory | null = null;
  try {
    const r = await timed(async () =>
      service.rpc("cl_health_record", { failed_in: failed, total_in: checks.length }),
    );
    if (!r.error && r.data && Array.isArray(r.data.recent)) history = r.data as HealthHistory;
  } catch {
    /* No false zero on a missing report. */
  }
  let windows: WindowStats[] | undefined;
  try {
    const result = await timed(async () =>
      service.rpc("cl_service_windows", { checks_in: checks }),
    );
    if (!result.error && Array.isArray(result.data) && result.data.length === 3)
      windows = result.data;
  } catch {
    /* history independent from live probes */
  }
  const m = meta as Meta | null,
    o = orphan as { paths: string[]; version: string; items?: DetachedItem[] } | null;
  const sha = process.env["VERCEL_GIT_COMMIT_SHA"];
  const env = process.env["VERCEL_ENV"];
  return {
    checked,
    extended,
    windows,
    items: o?.items,
    checks,
    queued,
    detached: o?.paths.length ?? null,
    version: o?.version ?? null,
    usage:
      m && [m.db_bytes, m.storage_bytes, m.storage_objects].every(Number.isFinite)
        ? {
            db_bytes: m.db_bytes,
            storage_bytes: m.storage_bytes,
            storage_objects: m.storage_objects,
          }
        : null,
    history,
    deployment: {
      host: process.env["VERCEL"] === "1" ? "Vercel" : "Application",
      commit: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha : null,
      environment: env === "production" || env === "preview" || env === "development" ? env : null,
    },
  };
}
