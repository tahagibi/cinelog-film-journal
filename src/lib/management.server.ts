import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OFFICIAL } from "./official";
import { cleanup, verifyOperator } from "./account.server";
import { ready, snapshot } from "./chat-storage.server";
import type { ManagementAction, Report, Ranking } from "./management.functions";
const service = supabaseAdmin as unknown as SupabaseClient;

async function favorites() {
  // Use only public showcases. Never open private library backups.
  const counts = new Map<string, number>();
  if (!(await ready())) return [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await service
      .from("profiles")
      .select("user_id")
      .eq("is_private", false)
      .order("user_id")
      .range(offset, offset + 99);
    if (error) throw Error("Profiles unavailable");
    for (let i = 0; i < data.length; i += 6)
      await Promise.all(
        data.slice(i, i + 6).map(async (p) => {
          const doc = await snapshot<{ profile: { favorites: string[] } | null }>(
            "showcases/" + p.user_id,
          );
          for (const id of new Set(doc.value?.profile?.favorites ?? []))
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }),
      );
    if (data.length < 100) break;
  }
  const ids = [...counts.keys()].sort(
    (a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b),
  );
  const top: Ranking[] = [];
  for (let i = 0; i < ids.length && top.length < 10; i += 50) {
    const { data, error } = await service
      .from("films")
      .select("id,title,year")
      .eq("source", "tmdb")
      .not("source_id", "like", "tv-%")
      .in("id", ids.slice(i, i + 50));
    if (error) throw Error("Films unavailable");
    for (const film of data)
      top.push({ title: film.title, year: film.year, total: counts.get(film.id)! });
  }
  return top.sort((a, b) => b.total - a.total || a.title.localeCompare(b.title)).slice(0, 10);
}
async function detached(actor: string) {
  const { data, error } = await service.rpc("cl_detached_actions", { actor_in: actor });
  if (error || !Array.isArray(data)) throw Error("Preview unavailable");
  const paths: string[] = data.map((r) => r.path);
  if (paths.some((p) => !/^actions\/[a-f0-9-]{36}_[a-f0-9-]{36}\/[A-Za-z0-9_-]+$/.test(p)))
    throw Error("Invalid path");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(paths)),
  );
  return {
    paths,
    version: Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join(""),
  };
}
async function tmdb() {
  const key = process.env["TMDB_API_KEY"];
  if (!key) return false;
  const url = new URL("https://api.themoviedb.org/3/configuration");
  const headers: Record<string, string> = {};
  if (key.startsWith("eyJ")) headers["authorization"] = "Bearer " + key;
  else url.searchParams.set("api_key", key);
  return (await fetch(url, { headers, signal: AbortSignal.timeout(4000), redirect: "error" })).ok;
}
export async function manage(
  db: SupabaseClient,
  actor: string,
  input: ManagementAction,
): Promise<Report> {
  const owner = await db.rpc("cl_is_owner");
  if (owner.error || owner.data !== true) throw Error("Access denied");
  async function log(op: string, target: string | null, reason: string) {
    const { error } = await service.rpc("cl_admin_log", {
      actor_in: actor,
      op_in: op,
      target_in: target,
      reason_in: reason,
    });
    if (error) throw Error("Audit unavailable");
  }
  if (input.op === "delete") {
    if (input.target === actor || input.target === OFFICIAL || input.reason.trim().length < 3)
      throw Error("Protected account");
    const { data, error } = await service
      .from("profiles")
      .select("username")
      .eq("user_id", input.target)
      .single();
    if (error || !data?.username || input.confirmation !== "@" + data.username)
      throw Error("Account mismatch");
    if ((await verifyOperator(actor, input.password)) !== "ok") throw Error("Verification failed");
    await log("delete_requested", input.target, input.reason);
    const result = await service.auth.admin.deleteUser(input.target);
    if (result.error) {
      await log("delete_failed", input.target, input.reason);
      throw Error("Deletion failed");
    }
    await log("deleted", input.target, input.reason).catch(() =>
      console.warn("Deletion result pending"),
    );
    await cleanup(service).catch(() => console.warn("Cleanup pending"));
    return {};
  }
  if (input.op === "cleanup") {
    const { paths, version } = await detached(actor);
    if (!paths.length || version !== input.version) throw Error("Preview changed");
    await log("clean_requested", null, String(paths.length));
    const removed = await service.storage.from("cinelog-text-v1").remove(paths);
    if (removed.error || removed.data?.length !== paths.length) throw Error("Partial cleanup");
    await log("clean_actions", null, String(paths.length));
    return {};
  }
  const start = Date.now();
  const { data, error } = await db.rpc("cl_management", {
    view_in: input.op,
    step_in: input.op === "growth" ? input.step : "day",
    offset_in: input.op === "audit" ? input.page * 20 : 0,
  });
  if (error || !data) throw Error("Metrics unavailable");
  if (input.op === "growth") return data;
  if (input.op === "audit") return { audit: data };
  if (input.op === "films") return { watched: data, favorites: await favorites() };
  const latency = Date.now() - start;
  const [auth, storage, api, items] = await Promise.all([
    service.auth.admin
      .getUserById(actor)
      .then((r) => !r.error && r.data.user?.id === actor)
      .catch(() => false),
    ready().catch(() => false),
    tmdb().catch(() => false),
    detached(actor),
  ]);
  return {
    health: {
      queued: data.queued,
      checked: data.checked,
      auth,
      storage,
      tmdb: api,
      latency,
      detached: items.paths.length,
      version: items.version,
    },
  };
}
