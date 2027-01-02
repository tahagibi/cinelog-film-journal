import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canSchedule,
  dayOnly,
  istanbulDay,
  needsReleaseCheck,
  reminderDay,
  shouldTrigger,
  turkishRelease,
  type ReleaseReminder,
} from "@/lib/release-reminders";
import { reminders } from "@/lib/release-reminders.server";
const tmdb = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tmdb.server", () => ({ releaseDetails: tmdb }));
const at = (s: string) => new Date(s + "T12:00:00Z");
type Row = ReleaseReminder & { member: string };
const scheduled = (overrides: Partial<Row> = {}): Row => ({
  member: "alice",
  tmdb_id: 1,
  title: "Film",
  release_on: "2027-01-08",
  lead_days: 1,
  checked_at: "2027-01-01T12:00:00Z",
  check_ok: true,
  triggered_at: null,
  read_at: null,
  ...overrides,
});
function makeDb(initial: Row[] = []) {
  const rows = [...initial];
  const supabase = {
    from(table: string) {
      expect(table).toBe("movie_release_reminders");
      const filters: ((row: Row) => boolean)[] = [];
      let operation = "select",
        change: Partial<Row> = {},
        head = false,
        single = false,
        max = Infinity;
      const q = {
        select(_fields: string, options?: { head?: boolean }) {
          head = !!options?.head;
          return q;
        },
        eq(key: keyof Row, val: unknown) {
          filters.push((r) => r[key] === val);
          return q;
        },
        is(key: keyof Row, val: unknown) {
          return q.eq(key, val);
        },
        not(key: keyof Row, _operator: string, val: unknown) {
          filters.push((r) => r[key] !== val);
          return q;
        },
        limit(n: number) {
          max = n;
          return q;
        },
        maybeSingle() {
          single = true;
          return q;
        },
        update(value: Partial<Row>) {
          operation = "update";
          change = value;
          return q;
        },
        upsert(value: Row) {
          operation = "upsert";
          change = value;
          return q;
        },
        delete() {
          operation = "delete";
          return q;
        },
        then(resolve: (value: unknown) => void) {
          let selected = rows.filter((r) => filters.every((f) => f(r))).slice(0, max);
          if (operation === "update") selected.forEach((r) => Object.assign(r, change));
          if (operation === "delete") selected.forEach((r) => rows.splice(rows.indexOf(r), 1));
          if (operation === "upsert") {
            const old = rows.find(
              (r) => r.member === change.member && r.tmdb_id === change.tmdb_id,
            );
            if (old) Object.assign(old, change);
            else rows.push(change as Row);
            selected = [];
          }
          const copy = selected.map((r) => ({ ...r }));
          resolve({
            data: head ? null : single ? (copy[0] ?? null) : copy,
            count: copy.length,
            error: null,
          });
        },
      };
      return q;
    },
  } as unknown as SupabaseClient;
  return { rows, ctx: { supabase, userId: "alice" } };
}
describe("release calendar", () => {
  it("uses Istanbul midnight rather than UTC or browser time", () => {
    expect(istanbulDay(new Date("2026-12-31T20:59:59Z"))).toBe("2026-12-31");
    expect(istanbulDay(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01-01");
  });
  it("selects earliest general Turkish theatrical date before limited and ignores other countries and digital", () => {
    expect(
      turkishRelease([
        { iso_3166_1: "US", release_dates: [{ type: 3, release_date: "2026-12-01" }] },
        {
          iso_3166_1: "TR",
          release_dates: [
            { type: 4, release_date: "2026-12-02" },
            { type: 2, release_date: "2026-12-03" },
            { type: 3, release_date: "2027-01-15" },
            { type: 3, release_date: "2027-01-08T00:00:00Z" },
          ],
        },
      ]),
    ).toBe("2027-01-08");
    expect(
      turkishRelease([
        { iso_3166_1: "TR", release_dates: [{ type: 2, release_date: "2027-01-08" }] },
      ]),
    ).toBe("2027-01-08");
    expect(
      turkishRelease([
        { iso_3166_1: "TR", release_dates: [{ type: 4, release_date: "2027-01-08" }] },
      ]),
    ).toBeNull();
  });
  it("handles leap years, year boundaries and elapsed offsets", () => {
    expect(dayOnly("2027-02-29")).toBeNull();
    expect(dayOnly("2028-02-29")).toBe("2028-02-29");
    expect(reminderDay("2027-01-01", 7)).toBe("2026-12-25");
    expect(reminderDay("2027-01-01", 1)).toBe("2026-12-31");
    expect(canSchedule("2027-01-01", 0, "2027-01-01")).toBe(true);
    expect(canSchedule("2027-01-01", 1, "2027-01-01")).toBe(false);
  });
  it("requires fresh successful checks and retries failed lookups hourly", () => {
    const now = at("2027-01-07");
    expect(shouldTrigger(scheduled(), now)).toBe(false);
    expect(needsReleaseCheck(scheduled(), now)).toBe(true);
    expect(shouldTrigger(scheduled({ checked_at: now.toISOString() }), now)).toBe(true);
    expect(
      needsReleaseCheck(scheduled({ checked_at: now.toISOString(), check_ok: false }), now),
    ).toBe(false);
    expect(
      needsReleaseCheck(
        scheduled({ checked_at: now.toISOString(), check_ok: false }),
        new Date(+now + 3600000),
      ),
    ).toBe(true);
  });
});
describe("member-scoped scheduling", () => {
  beforeEach(() => tmdb.mockReset());
  it("validates authoritative date, saves once and rejects elapsed offset", async () => {
    const { ctx, rows } = makeDb();
    tmdb.mockResolvedValue({ title: "Film", release_on: "2027-01-08" });
    await reminders(ctx, { op: "save", id: 1, lead: 7 }, at("2027-01-01"));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.triggered_at).toBe(at("2027-01-01").toISOString());
    await expect(reminders(ctx, { op: "save", id: 1, lead: 7 }, at("2027-01-02"))).rejects.toThrow(
      "Release date unavailable",
    );
    await reminders(ctx, { op: "save", id: 1, lead: 1 }, at("2027-01-02"));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.triggered_at).toBeNull();
  });
  it("reschedules changed dates and triggers only once", async () => {
    const { ctx, rows } = makeDb([scheduled()]);
    tmdb.mockResolvedValue({ title: "Film", release_on: "2027-01-15" });
    expect((await reminders(ctx, { op: "list" }, at("2027-01-07")))[0]!.triggered_at).toBeNull();
    expect(rows[0]!.release_on).toBe("2027-01-15");
    await reminders(ctx, { op: "list" }, at("2027-01-14"));
    expect(rows[0]!.triggered_at).toBe(at("2027-01-14").toISOString());
    await reminders(ctx, { op: "list" }, at("2027-01-15"));
    expect(tmdb).toHaveBeenCalledTimes(2);
  });
  it("waits for a confirmed date and retries provider errors", async () => {
    const { ctx, rows } = makeDb([scheduled()]);
    tmdb.mockRejectedValueOnce(Error("network"));
    await reminders(ctx, { op: "list" }, at("2027-01-07"));
    expect(rows[0]!.check_ok).toBe(false);
    expect(rows[0]!.triggered_at).toBeNull();
    tmdb.mockResolvedValueOnce({ title: "Film", release_on: null });
    await reminders(ctx, { op: "list" }, new Date(+at("2027-01-07") + 3600000));
    expect(rows[0]!.release_on).toBeNull();
    expect(rows[0]!.triggered_at).toBeNull();
    tmdb.mockResolvedValueOnce({ title: "Film", release_on: "2027-01-10" });
    await reminders(ctx, { op: "list" }, at("2027-01-09"));
    expect(rows[0]!.triggered_at).toBe(at("2027-01-09").toISOString());
  });
  it("marks only delivered own rows read and never removes another member's row", async () => {
    const { ctx, rows } = makeDb([
      scheduled({ triggered_at: at("2027-01-01").toISOString() }),
      scheduled({ tmdb_id: 2 }),
      scheduled({ member: "bob", triggered_at: at("2027-01-01").toISOString() }),
    ]);
    await reminders(ctx, { op: "readAll" }, at("2027-01-01"));
    expect(rows[0]!.read_at).toBe(at("2027-01-01").toISOString());
    expect(rows[1]!.read_at).toBeNull();
    expect(rows[2]!.read_at).toBeNull();
    await reminders(ctx, { op: "remove", id: 1 }, at("2027-01-01"));
    expect(rows.map((r) => r.member)).toEqual(["alice", "bob"]);
  });
});
it("delivers all due reminders on the first check, with bounded concurrency", async () => {
  const { ctx } = makeDb(Array.from({ length: 13 }, (_, i) => scheduled({ tmdb_id: i + 1 })));
  let active = 0,
    peak = 0;
  tmdb.mockImplementation(async () => {
    peak = Math.max(++active, peak);
    await Promise.resolve();
    active--;
    return { title: "Film", release_on: "2027-01-08" };
  });
  const rows = await reminders(ctx, { op: "list" }, at("2027-01-07"));
  expect(rows.filter((r) => r.triggered_at)).toHaveLength(13);
  expect(peak).toBeLessThanOrEqual(6);
});
