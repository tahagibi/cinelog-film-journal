import type { SupabaseClient } from "@supabase/supabase-js";
import type { DetachedItem } from "./system-health";
export async function readUnlinked(service: SupabaseClient, actor: string) {
  const { data, error } = await service.rpc("cl_unlinked_info", { actor_in: actor });
  if (error || !Array.isArray(data) || data.length > 500) throw Error("Preview unavailable");
  const groups = new Map<string, number>();
  const paths: string[] = [];
  const items: DetachedItem[] = data.map((row) => {
    const path: string = row.path;
    if (
      !/^actions\/[a-f0-9-]{36}_[a-f0-9-]{36}\/[A-Za-z0-9_-]+$/.test(path) ||
      !Number.isFinite(Date.parse(row.created_on)) ||
      !Number.isFinite(Date.parse(row.eligible_after)) ||
      !row.object_id
    )
      throw Error("Invalid preview");
    paths.push(path);
    const [, post = "", file = ""] = path.split("/");
    if (!groups.has(post)) groups.set(post, groups.size + 1);
    return {
      group: groups.get(post)!,
      created: row.created_on,
      eligible: row.eligible_after,
      kind: file.startsWith("like_")
        ? "like"
        : file.startsWith("heart_")
          ? "heart"
          : /^(ballot|vote)_/.test(file)
            ? "vote"
            : /^[a-f0-9-]{36}_[a-f0-9-]{36}$/.test(file)
              ? "comment"
              : "other",
    };
  });
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify(data.map((r) => [r.path, r.object_id, r.eligible_after])),
    ),
  );
  return {
    items,
    paths,
    version: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
  };
}
export async function sweep(service: SupabaseClient, actor: string, removedPosts?: Set<string>) {
  const first = await readUnlinked(service, actor);
  const eligible = first.paths.filter(
    (path, i) =>
      first.items[i]?.kind !== "other" &&
      (removedPosts
        ? removedPosts.has(path.split("/")[1]!)
        : Date.parse(first.items[i]!.eligible) <= Date.now()),
  );
  if (!eligible.length) return first;
  const log = async (op: string) => {
    const { error } = await service.rpc("cl_admin_log", {
      actor_in: actor,
      op_in: op,
      target_in: null,
      reason_in: (removedPosts ? "bin" : "7d") + " · " + eligible.length,
    });
    if (error) throw Error("Audit unavailable");
  };
  await log("clean_requested");
  const fresh = await readUnlinked(service, actor);
  if (first.version !== fresh.version) return fresh;
  const result = await service.storage.from("cinelog-text-v1").remove(eligible);
  if (result.error || result.data?.length !== eligible.length) throw Error("Partial cleanup");
  await log("clean_actions");
  return readUnlinked(service, actor);
}
