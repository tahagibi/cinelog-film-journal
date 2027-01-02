import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectHealth, measure } from "@/lib/system-health.server";
import { summarize, type SystemHealth } from "@/lib/system-health";
import { SystemHealthPanel } from "@/components/system-health";
const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  details: vi.fn(),
  release: vi.fn(),
  runtime: vi.fn(),
}));
vi.mock("@/lib/tmdb.server", () => ({
  searchMovies: mocks.search,
  movieDetails: mocks.details,
  releaseDetails: mocks.release,
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.runtime } }));
import { recordServerFailure } from "@/lib/runtime-health.server";
const history = {
  errors: 2,
  samples: 2,
  failed_samples: 1,
  recent: [
    { slot: "2027-01-01T00:00:00Z", checked_at: "2027-01-01T00:00:02Z", failed: 1, total: 14 },
  ],
};
function services({ fail = false, publicMedia = false } = {}) {
  const dbRpc = vi.fn((op: string) =>
    op === "cl_my_sessions"
      ? Promise.resolve({ data: [{ is_current: true }] })
      : op === "cl_review_alerts"
        ? { limit: async () => ({ data: [], error: null }) }
        : Promise.resolve({ data: fail ? null : { queued: 0 }, error: fail ? "bad" : null }),
  );
  const filtered = vi.fn(() => Promise.resolve({ error: null, status: 200 }));
  const read = vi.fn(() => ({
    select: () => ({
      limit: () => ({
        eq: filtered,
        then: (r: (value: object) => void) => r({ error: null, status: 200 }),
      }),
    }),
  }));
  const rpc = vi.fn(async (op: string) =>
    op === "cl_health_write"
      ? { data: !fail }
      : op === "cl_health_meta"
        ? {
            data: fail
              ? null
              : {
                  rls: true,
                  diagnostic_private: true,
                  db_bytes: 10485760,
                  storage_bytes: 1048576,
                  storage_objects: 3,
                },
          }
        : { data: fail ? null : history },
  );
  const list = vi.fn(async (_path: string): Promise<{ data: unknown[]; error: string | null }> => ({
    data: [],
    error: null,
  }));
  const service = {
    rpc,
    auth: { admin: { getUserById: async () => ({ data: { user: { id: "me" } } }) } },
    storage: {
      getBucket: async (name: string) => ({
        data: { public: publicMedia && name === "cinelog-post-media-v1" },
      }),
      from: () => ({ list }),
    },
  };
  return {
    db: { rpc: dbRpc, from: read } as unknown as SupabaseClient,
    service: service as unknown as SupabaseClient,
    rpc,
    filtered,
    list,
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("TMDB_API_KEY", "test-only");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ images: { secure_base_url: "https://example.invalid/" } }),
    })),
  );
  mocks.search.mockResolvedValue({ results: [{ ref: "tmdb-12" }] });
  mocks.details.mockResolvedValue({ source_id: "12" });
  mocks.release.mockResolvedValue({ title: "Finding Nemo", release_on: "2003-01-01" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("system monitoring", () => {
  it("keeps passed, partial, failed and unmeasurable results distinct", async () => {
    const rows = await Promise.all([
      measure("runtime", async () => true),
      measure("auth", async () => true, true),
      measure("storage", async () => false),
      measure("security", async () => null),
    ]);
    expect(summarize(rows)).toEqual({ ok: 1, limited: 1, failed: 1, unknown: 1 });
    expect(
      (
        await measure("database", async () => {
          throw Error("private details");
        })
      ).status,
    ).toBe("failed");
    expect(JSON.stringify(rows)).not.toContain("private details");
  });
  it("reports independent probes and only writes diagnostic data", async () => {
    const { db, service, rpc, filtered, list } = services();
    const h = await collectHealth(db, service, "me", async () => ({
      paths: ["synthetic"],
      version: "sha",
    }));
    expect(h.checks).toHaveLength(18);
    expect(h.checks.find((c) => c.id === "write")?.status).toBe("ok");
    expect(h.checks.find((c) => c.id === "chat")?.status).toBe("limited");
    expect(h.detached).toBe(1);
    expect(h.history?.errors).toBe(2);
    expect(rpc).toHaveBeenCalledWith("cl_health_record", { failed_in: 0, total_in: 18 });
    expect(filtered).toHaveBeenCalledWith("member", "me");
    for (const path of ["inbox/me", "library/me", "posts", "profile"])
      expect(list).toHaveBeenCalledWith(path, { limit: 1 });
  });
  it("does not turn unavailable counts into zero or a healthy status", async () => {
    const { db, service } = services({ fail: true, publicMedia: true });
    const h = await collectHealth(db, service, "me", async () => {
      throw Error("unavailable");
    });
    expect(h.queued).toBeNull();
    expect(h.detached).toBeNull();
    expect(h.version).toBeNull();
    expect(h.history).toBeNull();
    expect(h.usage).toBeNull();
    expect(h.checks.find((c) => c.id === "database")?.status).toBe("failed");
    expect(h.checks.find((c) => c.id === "security")?.status).toBe("unknown");
    expect(h.checks.find((c) => c.id === "media")?.status).toBe("failed");
    expect(h.checks.find((c) => c.id === "auth")?.status).toBe("limited");
  });
  it("records only 5xx status counts, never request or user data", async () => {
    mocks.runtime.mockReturnValue({ abortSignal: async () => ({ error: null }) });
    const env = { SUPABASE_SERVICE_ROLE_KEY: "mock" };
    await recordServerFailure(200, env);
    await recordServerFailure(401, env);
    await recordServerFailure(500, {});
    await recordServerFailure(503, env);
    expect(mocks.runtime.mock.calls).toEqual([["cl_health_error"]]);
    mocks.runtime.mockImplementation(() => {
      throw Error("offline");
    });
    await expect(recordServerFailure(500, env)).resolves.toBeUndefined();
  });
  it("renders scope and unavailable metrics, with functional auto-refresh toggle", () => {
    const h: SystemHealth = {
      checked: "2027-01-01",
      checks: [{ id: "auth", status: "limited", ms: 10 }],
      queued: null,
      detached: null,
      version: null,
      usage: null,
      history: null,
      deployment: { host: "Vercel", commit: null, environment: null },
    };
    const setAuto = vi.fn();
    render(<SystemHealthPanel health={h} tr refreshing={false} auto setAuto={setAuto} />);
    expect(screen.getByText("Servis kontrolleri")).toBeVisible();
    expect(screen.getByText("Geçmiş alınamadı; sıfır hata varsayılmıyor.")).toBeVisible();
    expect(screen.getByText("Kullanım ölçülemedi.")).toBeVisible();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(setAuto).toHaveBeenCalledWith(false);
  });
});
const preview = async () => ({ paths: [], version: "test" });
it.each([
  ["inbox/me", "chat"],
  ["library/me", "sync"],
  ["posts", "posts"],
  ["profile", "media"],
])("isolates failure of %s to %s", async (path, id) => {
  const { db, service, list } = services();
  list.mockImplementation(async (p) => ({ data: [], error: p === path ? "unavailable" : null }));
  const h = await collectHealth(db, service, "me", preview);
  expect(h.checks.filter((c) => c.status === "failed").map((c) => c.id)).toEqual([id]);
});
it.each([
  [null, "unknown"],
  ["2027-02-29", "failed"],
  ["2028-02-29", "limited"],
])("validates the Turkish release date %s", async (date, expected) => {
  const { db, service } = services();
  mocks.release.mockResolvedValue({ title: "Example", release_on: date });
  const h = await collectHealth(db, service, "me", preview);
  expect(h.checks.find((c) => c.id === "reminders")?.status).toBe(expected);
});
it("checks all fourteen basic services without showing warnings on a successful report", async () => {
  const { db, service } = services();
  const h = await collectHealth(db, service, "me", preview);
  expect(h.checks.filter((c) => c.status === "limited").map((c) => c.id)).toEqual([
    "runtime",
    "auth",
    "security",
    "storage",
    "chat",
    "notifications",
    "posts",
    "media",
    "sync",
    "reminders",
    "sessions",
    "library",
    "notes",
    "discussion",
  ]);
  expect(summarize(h.checks)).toEqual({ ok: 4, limited: 14, failed: 0, unknown: 0 });
  render(<SystemHealthPanel health={h} tr refreshing={false} auto setAuto={vi.fn()} />);
  expect(screen.getAllByRole("article")).toHaveLength(18);
  expect(screen.getAllByText("Temel test geçti")).toHaveLength(15);
  expect(screen.queryByRole("status")).toBeNull();
  for (const card of screen.getAllByRole("article"))
    expect(card.querySelector(".text-gold,.text-destructive")).toBeNull();
});
it("flags a mismatched auth result, unusable notification data and malformed configuration", async () => {
  const { db, service } = services();
  vi.spyOn(db, "rpc").mockImplementation(((op: string) =>
    op === "cl_review_alerts"
      ? { limit: async () => ({ data: null, error: null }) }
      : Promise.resolve({ data: { queued: 0 } })) as unknown as typeof db.rpc);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({}) })),
  );
  const h = await collectHealth(db, service, "other", preview);
  expect(h.checks.filter((c) => c.status === "failed").map((c) => c.id)).toEqual([
    "auth",
    "notifications",
    "tmdb",
    "sessions",
  ]);
  render(<SystemHealthPanel health={h} tr refreshing={false} auto setAuto={vi.fn()} />);
  expect(screen.getByRole("status")).toHaveTextContent("Kimlik doğrulama");
  expect(screen.getByRole("status")).toHaveTextContent("Bildirimler");
});
it("times out a stalled service", async () => {
  vi.useFakeTimers();
  try {
    const pending = measure("chat", () => new Promise(() => {}), true);
    await vi.advanceTimersByTimeAsync(8501);
    expect((await pending).status).toBe("failed");
  } finally {
    vi.useRealTimers();
  }
});

it("reports extended probes only when all three diagnostic objects round trip", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      text: async () => "CineLog",
      json: async () => ({ images: { secure_base_url: "https://example.invalid/" } }),
    })),
  );
  const { db, service, list } = services();
  const objects = new Map<string, Uint8Array>();
  const remove = vi.fn(async ([key]: string[]) => ({ data: objects.delete(key!) ? [{}] : [] }));
  const store = {
    list,
    upload: async (key: string, payload: Uint8Array) => {
      objects.set(key, payload);
      return {};
    },
    download: async (key: string) => ({ data: { arrayBuffer: async () => objects.get(key) } }),
    remove,
  };
  service.storage.from = () => store as unknown as ReturnType<typeof service.storage.from>;
  const h = await collectHealth(db, service, "me", preview, true);
  expect(h.extended).toBe(true);
  expect(objects.size).toBe(0);
  expect(remove).toHaveBeenCalledTimes(3);
  expect(summarize(h.checks)).toEqual({ ok: 7, limited: 11, failed: 0, unknown: 0 });
});
