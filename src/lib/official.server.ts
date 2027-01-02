import { sweep } from "./unlinked.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OFFICIAL, type CatalogEntry } from "./official";
import type { OfficeAction } from "./official.functions";
import { publishOfficial } from "./text-posts.server";

// Objects can disappear between the catalog snapshot and the storage request.
function missingObject(error: { statusCode?: string | undefined; message: string }) {
  return (
    error.statusCode === "NoSuchKey" ||
    /^(object not found|the resource was not found)\.?$/i.test(error.message)
  );
}
export async function runOffice(
  db: SupabaseClient,
  data: OfficeAction,
  actor?: string,
): Promise<{
  rows: CatalogEntry[];
  next: number | null;
  trash?: { count: number; version: string };
}> {
  const owner = await db.rpc("cl_is_owner");
  if (owner.error || owner.data !== true) throw Error("Access denied");
  const files = supabaseAdmin.storage.from("cinelog-text-v1");
  const empty = { rows: [], next: null };
  if (data.op === "trashPreview" || data.op === "emptyTrash") {
    const result = await db.rpc("cl_empty_trash", {
      expected_in: data.op === "emptyTrash" ? data.version : null,
    });
    if (result.error || !result.data) throw Error("Trash unavailable or changed");
    if (data.op === "trashPreview") return { ...empty, trash: result.data };
    const paths: string[] = result.data.paths;
    if (
      !Array.isArray(paths) ||
      !paths.every((path) =>
        /^bin\/[0-9]{13}\/(posts\/[a-f0-9-]{36}_[a-f0-9-]{36}|actions\/[a-f0-9-]{36}_[a-f0-9-]{36}\/[a-f0-9-]{36}_[a-f0-9-]{36})$/.test(
          path,
        ),
      )
    )
      throw Error("Invalid archive");
    for (let i = 0; i < paths.length; i += 100) {
      const batch = paths.slice(i, i + 100);
      const deleted = await files.remove(batch);
      if (deleted.error || deleted.data?.length !== batch.length) throw Error("Incomplete cleanup");
    }
    const parents = new Set(
      paths.filter((path) => path.split("/")[2] === "posts").map((path) => path.split("/")[3]!),
    );
    if (actor && parents.size)
      await sweep(supabaseAdmin as unknown as SupabaseClient, actor, parents).catch(() =>
        console.warn("Related cleanup pending"),
      );
    return empty;
  }
  if (data.op === "publish") {
    const id = OFFICIAL + "_" + crypto.randomUUID();
    await publishOfficial(id, data.body, data.comments);
    const { error } = await db.rpc("cl_register_post", {
      post_in: id,
      preview_in: data.body,
      days_in: data.pin,
      notify_in: data.notify,
    });
    if (error) {
      await files.remove(["posts/" + id]);
      throw Error("Registration failed");
    }
    return empty;
  }
  if (data.op === "list") {
    const { data: items, error } = await db.rpc("cl_catalog", {
      mode_in: data.mode,
      offset_in: data.offset,
    });
    if (error) throw Error("Catalog unavailable");
    const batch = (items as CatalogEntry[]).slice(0, 20);
    const term = data.term.trim().toLocaleLowerCase("tr-TR").replace(/^@/, "");
    const rows = await Promise.all(
      batch.map(async (row) => {
        if (row.path) {
          const result = await files.download(row.path);
          if (result.error) {
            if (missingObject(result.error)) return null;
            throw Error("Storage unavailable");
          }
          const doc = JSON.parse(await result.data.text());
          row.body = doc.body || doc.poll?.join(" · ") || "📷";
        }
        return row;
      }),
    );
    return {
      rows: rows
        .filter((r): r is CatalogEntry => r !== null)
        .filter((r) =>
          [r.body, r.username, r.ref, r.author, r.reply].some((v) =>
            v?.toLocaleLowerCase("tr-TR").includes(term),
          ),
        ),
      next: items.length > 20 ? data.offset + 20 : null,
    };
  }
  const t = data.target;
  const reply = t.kind === "post" ? t.reply : null;
  let moved: { from: string; to: string } | undefined;
  if (t.kind === "post") {
    const root = "posts/" + t.ref;
    let path = root;
    if (data.restore) {
      const a = data.archive || "";
      if (!/^bin\/[0-9]{13}\//.test(a) || Number(a.split("/")[1]) <= Date.now() - 30 * 86400000)
        throw Error("Expired");
      path = a.slice(18);
      if (
        reply
          ? !(
              path.startsWith("actions/" + t.ref + "/") &&
              /^[a-f0-9-]{36}_[a-f0-9-]{36}$/.test(path.split("/")[2] || "") &&
              path.endsWith("_" + reply) &&
              path.split("/").length === 3
            )
          : path !== root
      )
        throw Error("Invalid target");
      moved = { from: a, to: path };
    } else {
      if (reply) {
        const folder = "actions/" + t.ref;
        const result = await files.list(folder, { search: reply, limit: 100 });
        if (result.error) throw Error("Storage unavailable");
        const match = result.data.find(
          (v) => /^[a-f0-9-]{36}_[a-f0-9-]{36}$/.test(v.name) && v.name.endsWith("_" + reply),
        );
        if (!match) return empty;
        path = folder + "/" + match.name;
      }
      moved = { from: path, to: "bin/" + Date.now() + "/" + path };
    }
    const result = await files.move(moved.from, moved.to);
    if (result.error && !data.restore && missingObject(result.error)) return empty;
    if (result.error) throw Error("Move failed");
  }
  const { error } = await db.rpc("cl_moderate", {
    kind_in: t.kind,
    ref_in: t.ref,
    reply_in: reply ?? null,
    restore_in: data.restore,
  });
  if (error) {
    if (moved) await files.move(moved.to, moved.from);
    throw Error("Failed");
  }
  return empty;
}
