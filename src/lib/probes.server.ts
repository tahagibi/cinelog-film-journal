import type { SupabaseClient } from "@supabase/supabase-js";
// Isolated names keep diagnostic objects out of every user-facing index.
export async function roundTrip(service: SupabaseClient, name: string, image = false) {
  const bucket = service.storage.from(name);
  const key = "diagnostics/" + crypto.randomUUID() + ".json";
  const payload = new TextEncoder().encode(
    JSON.stringify(
      image
        ? "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        : { test: crypto.randomUUID() },
    ),
  );
  const upload = await bucket.upload(key, payload, {
    upsert: false,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (upload.error) return false;
  let valid = false;
  try {
    const { data, error } = await bucket.download(key);
    if (error || !data) throw Error("Unreadable probe");
    const received = new Uint8Array(await data.arrayBuffer());
    valid = received.length === payload.length && received.every((v, i) => v === payload[i]);
  } finally {
    await bucket.remove([key]).then((removed) => {
      if (removed.error || removed.data?.length !== 1) throw Error("Probe cleanup failed");
    });
  }
  return valid;
}
export async function publicResponse() {
  if (process.env["VERCEL_ENV"] !== "production") return null;
  const response = await fetch("https://cinelog-film-journal.vercel.app/login", {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  return response.ok && (await response.text()).includes("CineLog");
}
