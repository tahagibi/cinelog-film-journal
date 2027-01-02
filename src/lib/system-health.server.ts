import type { SupabaseClient } from "@supabase/supabase-js";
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
const probePath = "__cinelog_health";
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
  return (await fetch(url, { headers, signal: AbortSignal.timeout(4000), redirect: "error" })).ok;
}
export async function collectHealth(
  db: SupabaseClient,
  service: SupabaseClient,
  actor: string,
  detached: () => Promise<{ paths: string[]; version: string }>,
): Promise<SystemHealth> {
  let queued: number | null = null;
  let orphan: { paths: string[]; version: string } | null = null;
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
  const list = (name: string) =>
    timed(
      async () => !(await service.storage.from(name).list(probePath, { limit: 1 })).error,
    ).catch(() => false);
  const chat = list(buckets.chat),
    posts = list(buckets.posts),
    media = list(buckets.media);
  const read = async (table: string, member?: string) => {
    let q = db.from(table).select("*", { head: true }).limit(1);
    if (member) q = q.eq("member", member);
    return !(await q).error;
  };
  const metadata = timed(async () => {
    const r = await service.rpc("cl_health_meta");
    if (r.error || !r.data) throw Error("Health metadata unavailable");
    return r.data as Meta;
  }).catch(() => null);
  const release = timed(async () => {
    const row = await releaseDetails(12);
    return typeof row.title === "string" && !!row.title;
  }).catch(() => false);
  const checks = await Promise.all([
    Promise.resolve<HealthCheck>({ id: "runtime", status: "limited", ms: null }),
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
        return meta ? meta.rls && meta.diagnostic_private : null;
      },
      true,
    ),
    measure(
      "storage",
      async () => (await Promise.all(Object.values(bucketResults))).every(Boolean),
      true,
    ),
    measure("chat", async () => (await bucketResults.chat) && (await chat), true),
    measure("notifications", async () => !(await db.rpc("cl_review_alerts").limit(1)).error, true),
    measure(
      "posts",
      async () => (await bucketResults.posts) && (await posts) && (await read("reviews")),
      true,
    ),
    measure("media", async () => (await bucketResults.media) && (await media), true),
    measure("sync", async () => (await bucketResults.chat) && (await chat), true),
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
      async () => (await read("movie_release_reminders", actor)) && (await release),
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
  const m = meta as Meta | null,
    o = orphan as { paths: string[]; version: string } | null;
  const sha = process.env["VERCEL_GIT_COMMIT_SHA"];
  const env = process.env["VERCEL_ENV"];
  return {
    checked,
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
