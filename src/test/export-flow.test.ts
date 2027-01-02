import { it, expect, vi, beforeEach } from "vitest";
import { accountExport, collectPages } from "@/lib/account-export";
import { initial } from "@/hooks/use-library";
const fake = vi.hoisted(() => ({ getUser: vi.fn(), row: vi.fn(), chat: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: fake.getUser },
    from: (table: string) => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      range(start: number) {
        return fake.row(table, start);
      },
    }),
  },
}));
vi.mock("@/lib/text-posts.functions", () => ({
  myReposts: async () => ["mine"],
  readText: async () => ({
    items: [
      { author: { id: "one" }, body: "own post" },
      { author: { id: "two" }, body: "other post" },
    ],
    next: null,
  }),
}));
vi.mock("@/lib/chat.functions", () => ({
  inboxChat: async () => ({ settings: {}, rooms: [{ id: "group", state: "active" }], next: null }),
  readChat: fake.chat,
}));
vi.mock("@/lib/device.functions", () => ({ syncLibrary: async () => null }));
const active = () => true;
beforeEach(() => {
  vi.resetAllMocks();
  fake.getUser.mockResolvedValue({
    data: { user: { id: "one", email: "test@example.invalid", extra: "not exported" } },
  });
  fake.row.mockImplementation((table: string, start: number) => ({
    data:
      table === "film_notes"
        ? Array.from({ length: start ? 1 : 250 }, (_, i) => ({
            user_id: "one",
            film_id: start + i,
          }))
        : [],
  }));
  fake.chat.mockImplementation(({ data }) => ({
    before: data.before ? undefined : 8,
    messages: [
      { author: { id: "one" }, body: data.before ? "earlier" : "mine" },
      { author: { id: "two" }, body: "other message" },
    ],
  }));
});
it("exports all owned pages and only sent messages, omitting account internals", async () => {
  const data = await accountExport("one", initial, active);
  expect(data).toHaveProperty("film_notes.length", 251);
  expect(data.sentMessages.map((m) => m.body)).toEqual(["mine", "earlier"]);
  expect(data.posts).toHaveLength(1);
  expect(JSON.stringify(data)).not.toMatch(/other message|other post|not exported/);
});
it("aborts if another account signs in while preparing the file", async () => {
  fake.getUser
    .mockResolvedValueOnce({ data: { user: { id: "one" } } })
    .mockResolvedValueOnce({ data: { user: { id: "two" } } });
  await expect(accountExport("one", initial, active)).rejects.toThrow("Account changed");
});
it("aborts cancellation, read failures and stalled pagination", async () => {
  await expect(accountExport("one", initial, () => false)).rejects.toThrow("Cancelled");
  fake.row.mockResolvedValueOnce({ error: true });
  await expect(accountExport("one", initial, active)).rejects.toThrow("Missing");
  await expect(collectPages(async () => ({ items: [], next: 0 }))).rejects.toThrow("Incomplete");
});
