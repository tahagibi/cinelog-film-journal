import { supabaseAdmin } from "@/integrations/supabase/client.server";
const name = "cinelog-private-chats-v1";
const files = () => supabaseAdmin.storage.from(name);
export async function ready(create = false) {
  const storage = supabaseAdmin.storage;
  const check = await storage.getBucket(name);
  if (check.data?.public === false) return true;
  if (check.data || !/not found/i.test(check.error?.message ?? ""))
    throw Error("Private storage unavailable");
  if (!create) return false;
  const result = await storage.createBucket(name, {
    public: false,
    allowedMimeTypes: ["application/json"],
    fileSizeLimit: 5242880,
  });
  if (result.error && (await storage.getBucket(name)).data?.public !== false)
    throw Error("Storage unavailable");
  return true;
}
export class RevisionConflict extends Error {}
export async function put(path: string, obj: unknown, upsert = false) {
  const result = await files().upload(path, JSON.stringify(obj), {
    contentType: "application/json",
    cacheControl: "0",
    upsert,
  });
  if (
    result.error &&
    (("statusCode" in result.error && Number(result.error.statusCode) === 409) ||
      /already exists|duplicate/i.test(result.error.message))
  )
    throw new RevisionConflict();
  if (result.error) throw Error("Write failed");
}
export async function remove(path: string) {
  if ((await files().remove([path])).error) throw Error("Removal failed");
}
export async function get<T>(path: string): Promise<T> {
  const { data, error } = await files().download(path);
  if (error) throw Error("Read failed");
  return JSON.parse(await data.text());
}
export async function list(dir: string, limit: number, offset = 0, sort = "name") {
  const { data, error } = await files().list(dir, {
    limit,
    offset,
    sortBy: { column: sort, order: "desc" },
  });
  if (error) throw Error("Listing failed");
  return data.map((f) => f.name);
}
// A revision is never overwritten. Simultaneous updates compete for the same next key.
// A losing writer must refresh instead of replacing another member's changes.
export async function snapshot<T>(
  dir: string,
  retries = 2,
): Promise<{ value: T | null; commit: (next: T) => Promise<void> }> {
  const [version] = await list(dir, 1);
  const value = version ? await get<T>(dir + "/" + version) : null;
  if (version && value === null) {
    if (retries > 0) return snapshot<T>(dir, retries - 1);
    throw Error("Snapshot changed");
  }
  return {
    value,
    async commit(next: T) {
      const key = String(Number(version ?? 0) + 1).padStart(14, "0");
      await put(dir + "/" + key, next);
      // Retain an empty marker so a late concurrent writer cannot reuse this revision.
      if (version) await put(dir + "/" + version, null, true).catch(() => undefined);
    },
  };
}
