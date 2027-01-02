import { beforeEach, expect, it, vi } from "vitest";
import { accessTable, resetAccess, tables } from "./access-fake";
import {
  mutateChat,
  unreadCount,
  inbox,
  thread,
  photo,
  callRecipient,
  statusRecipients,
} from "@/lib/chat.server";
const { objects, storage } = vi.hoisted(() => {
  const objects = new Map<string, string>();
  const storage = {
    getBucket: vi.fn(async () => ({ data: { public: false } })),
    from: () => ({
      upload: async (path: string, value: string, opt: { upsert: boolean }) => {
        if (!opt.upsert && objects.has(path)) return { error: { statusCode: "409" } };
        objects.set(path, value);
        return {};
      },
      list: async (folder: string, opt: { limit: number; offset: number }) => ({
        data: [...objects.keys()]
          .filter((k) => k.startsWith(folder + "/"))
          .sort()
          .reverse()
          .slice(opt.offset ?? 0, (opt.offset ?? 0) + opt.limit)
          .map((k) => ({ name: k.slice(folder.length + 1) })),
      }),
      download: async (path: string) => {
        const raw = objects.get(path);
        return raw ? { data: { text: () => raw } } : { error: true };
      },
      remove: async (paths: string[]) => {
        paths.forEach((p) => objects.delete(p));
        return {};
      },
    }),
  };
  return { objects, storage };
});
vi.mock("@/integrations/supabase/client.server", async () => {
  const { accessTable } = await import("./access-fake");
  return {
    supabaseAdmin: {
      storage,
      from: accessTable,
      rpc: async (name: string, args: { sender_in: string; subject_in: { id: string } }) => {
        if (name !== "cl_report") throw Error(name);
        objects.set("reports/" + args.sender_in + "/" + args.subject_in.id, JSON.stringify(args));
        return { error: null };
      },
    },
  };
});
const a = "a",
  b = "b",
  c = "c",
  d = "d";
function ctx(userId: string, follow = false, privacy?: "pending" | "accepted" | "private") {
  return {
    userId,
    supabase: {
      from: (table: string) => {
        if (table in tables) return accessTable(table);
        const q = {
          select: () => q,
          eq: () => q,
          in: (_k: string, ids: string[]) => ({
            data:
              table === "follows"
                ? ids.map((id) => ({ following_id: id, status: privacy }))
                : ids.map((id) => ({
                    is_private: !!privacy,
                    user_id: id,
                    username: id === "b" ? "moviebuff" : id,
                    display_name: id,
                    avatar_url: "/" + id + ".jpg",
                  })),
          }),
          maybeSingle: () => ({
            data:
              table === "films"
                ? { title: "Film", year: 2000, poster_url: null }
                : follow
                  ? { status: "accepted" }
                  : null,
          }),
        };
        return q;
      },
    },
  } as unknown as Parameters<typeof mutateChat>[0];
}
const dm = { action: "createRoom", group: false, name: "", members: [b] } as const;
const start = (follow = false) => mutateChat(ctx(a, follow), { ...dm, members: [b] });
const send = (id: string, room: string, body: string) =>
  mutateChat(ctx(id), { action: "message", room, body });
const accept = (id: string, room: string) =>
  mutateChat(ctx(id), { action: "answerRoom", room, accept: true });
beforeEach(() => {
  objects.clear();
  resetAccess();
});
it("allows a single text request, keeps strangers out and updates unread counts", async () => {
  const room = await start();
  expect((await inbox(ctx(b), 0)).rooms).toHaveLength(0);
  await expect(
    mutateChat(ctx(a), { action: "message", room, body: "hi", photo: "x" }),
  ).rejects.toThrow();
  await send(a, room, "hi");
  expect((await inbox(ctx(b), 0)).rooms[0]).toMatchObject({
    state: "request",
    messages: [],
    unread: 1,
  });
  await expect(send(a, room, "again")).rejects.toThrow();
  await expect(send(b, room, "early")).rejects.toThrow();
  await expect(thread(ctx(c), room, 30)).rejects.toThrow();
  await expect(send(c, room, "outsider")).rejects.toThrow();
  await accept(b, room);
  const m = (await thread(ctx(b), room, 30)).messages[0]!;
  expect(m.body).toBe("hi");
  expect((await thread(ctx(a), room, 30)).messages[0]?.seen).toBe(false);
  await mutateChat(ctx(b), { action: "readRoom", room, through: m.id });
  expect((await inbox(ctx(b), 0)).rooms[0]?.unread).toBe(0);
  expect((await thread(ctx(a), room, 30)).messages[0]?.seen).toBe(true);
  expect(await mutateChat(ctx(b), { ...dm, members: [a] })).toBe(room);
});
it("supports private attachments, replies, reactions and owner-only deletion", async () => {
  const room = await start(true);
  await mutateChat(ctx(a), { action: "message", room, body: "🎬", photo: "private", film: "film" });
  const first = (await thread(ctx(b), room, 30)).messages[0]!;
  expect(first.film?.title).toBe("Film");
  expect(await photo(ctx(b), room, first.id)).toBe("private");
  await expect(photo(ctx(c), room, first.id)).rejects.toThrow();
  await mutateChat(ctx(b), { action: "react", room, message: first.id, emoji: "❤️" });
  await mutateChat(ctx(b), { action: "message", room, body: "reply", reply: first.id });
  expect((await thread(ctx(a), room, 30)).messages).toMatchObject([
    { reactions: ["❤️"] },
    { reply: first.id },
  ]);
  await expect(
    mutateChat(ctx(b), { action: "deleteMessage", room, message: first.id }),
  ).rejects.toThrow();
  await mutateChat(ctx(a), { action: "deleteMessage", room, message: first.id });
  await expect(photo(ctx(b), room, first.id)).rejects.toThrow();
  expect([...objects.values()].join("")).not.toContain("private");
});
it("protects pre-join history and denies access after group removal", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await send(a, room, "old");
  expect((await inbox(ctx(b), 0)).rooms[0]?.preview).toBeUndefined();
  expect((await thread(ctx(b), room, 30)).messages).toEqual([]);
  await accept(b, room);
  expect((await inbox(ctx(b), 0)).rooms[0]?.preview).toBeUndefined();
  await send(b, room, "new");
  expect((await inbox(ctx(a), 0)).rooms[0]?.preview).toMatchObject({
    sender: b,
    body: "new",
    mine: false,
  });
  expect((await thread(ctx(b), room, 30)).messages.map((m) => m.body)).toEqual(["new"]);
  await expect(mutateChat(ctx(b), { action: "removeMember", room, user: a })).rejects.toThrow();
  await expect(accept(d, room)).rejects.toThrow();
  await mutateChat(ctx(a), { action: "removeMember", room, user: b });
  await expect(thread(ctx(b), room, 30)).rejects.toThrow();
  expect((await inbox(ctx(b), 0)).rooms).toEqual([]);
});
it("respects disabled requests, declined requests and blocks", async () => {
  await mutateChat(ctx(b), { action: "preference", key: "requests", enabled: false });
  await expect(start()).rejects.toThrow();
  await mutateChat(ctx(b), { action: "preference", key: "requests", enabled: true });
  const room = await start();
  await send(a, room, "hello");
  await mutateChat(ctx(b), { action: "answerRoom", room, accept: false });
  await expect(send(a, room, "again")).rejects.toThrow();
  expect((await inbox(ctx(b), 0)).rooms).toEqual([]);
  objects.clear();
  await start(true);
  await mutateChat(ctx(b), { action: "block", user: a, enabled: true });
  await expect(send(a, room, "blocked")).rejects.toThrow();
  await expect(thread(ctx(a), room, 30)).rejects.toThrow();
});
it("refuses a public bucket", async () => {
  storage.getBucket.mockResolvedValueOnce({ data: { public: true } });
  await expect(start()).rejects.toThrow();
  expect(objects.size).toBe(0);
});
it("supports group films and one changeable vote per accepted member", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await accept(b, room);
  await mutateChat(ctx(b), { action: "groupFilm", room, ref: "film" });
  await mutateChat(ctx(a), { action: "poll", room, mode: "open" });
  const poll = (await thread(ctx(b), room, 30)).poll!.id;
  await mutateChat(ctx(a), { action: "suggest", room, poll, ref: "one" });
  await mutateChat(ctx(b), { action: "suggest", room, poll, ref: "two" });
  const view = await thread(ctx(a), room, 30);
  expect(view.films[0]?.username).toBe("moviebuff");
  expect(view.messages).toMatchObject([
    {
      watchlistAdded: true,
      author: { username: "moviebuff" },
      film: { ref: "film", title: "Film" },
    },
  ]);
  expect((await inbox(ctx(a), 0)).rooms[0]?.preview).toMatchObject({
    watchlistAdded: true,
    film: "Film",
  });
  expect((await thread(ctx(c), room, 30)).messages).toHaveLength(0);
  await expect(mutateChat(ctx(b), { action: "groupFilm", room, ref: "film" })).rejects.toThrow();
  await mutateChat(ctx(a), { action: "watched", room, ref: "film", watched: true });
  expect((await thread(ctx(a), room, 30)).messages).toHaveLength(1);
  await mutateChat(ctx(a), { action: "startVote", room, poll, duration: 5 });
  await expect(
    mutateChat(ctx(a), { action: "startVote", room, poll, duration: 5 }),
  ).rejects.toThrow();
  expect((await thread(ctx(b), room, 30)).messages).toMatchObject([
    { watchlistAdded: true },
    { pollStart: { id: poll, count: 2 } },
  ]);
  await expect(mutateChat(ctx(c), { action: "vote", room, poll, ref: "two" })).rejects.toThrow();
  for (const ref of ["one", "two"]) await mutateChat(ctx(b), { action: "vote", room, poll, ref });
  const result = await thread(ctx(a), room, 30);
  expect(result.films.length).toBe(1);
  expect(result.messages.filter((m) => m.pollStart)).toHaveLength(1);
  expect(result.poll?.options.map((o) => o.votes)).toEqual([0, 1]);
  const undo = { action: "vote", room, poll, ref: "two", withdraw: true } as const;
  await expect(mutateChat(ctx(a), undo)).rejects.toThrow();
  await expect(mutateChat(ctx(b), { ...undo, ref: "one" })).rejects.toThrow();
  await mutateChat(ctx(b), undo);
  const cleared = (await thread(ctx(b), room, 30)).poll;
  expect(cleared?.choice).toBeNull();
  expect(cleared?.options.map((o) => o.votes)).toEqual([0, 0]);
  await mutateChat(ctx(b), { action: "vote", room, poll, ref: "one" });
  expect((await thread(ctx(b), room, 30)).poll?.choice).toBe("one");
});
it("keeps both sides of a concurrent send and never duplicates a direct room", async () => {
  const room = await start(true);
  await send(a, room, "hello");
  await Promise.all([send(a, room, "first"), send(b, room, "second")]);
  expect((await thread(ctx(a), room, 30)).messages.map((m) => m.body).sort()).toEqual([
    "first",
    "hello",
    "second",
  ]);
  expect((await inbox(ctx(a), 0)).rooms).toHaveLength(1);
});
it("prevents accepting an empty draft and lets the other account initiate instead", async () => {
  const room = await start();
  await expect(accept(b, room)).rejects.toThrow();
  const reverse = await mutateChat(ctx(b), { ...dm, members: [a] });
  await send(b, reverse, "hello");
  expect((await inbox(ctx(a), 0)).rooms[0]?.state).toBe("request");
});
import { excluded, ownBlocks, canOpenMember } from "@/lib/blocks.server";
import { syncDevice, eraseCopies } from "@/lib/device.server";
import { syncPlan } from "@/lib/device-sync";
import { liveTopic } from "@/lib/live.server";
import { fileReport } from "@/lib/reports.server";
it("hides both inboxes during a block and recovers on unblock", async () => {
  const room = await start(true);
  await mutateChat(ctx(a), { action: "message", room, body: "hello", photo: "private" });
  const message = (await thread(ctx(b), room, 10)).messages[0]!.id;
  expect(await photo(ctx(b), room, message)).toBe("private");
  await mutateChat(ctx(b), { action: "block", user: a, enabled: true });
  await expect(photo(ctx(b), room, message)).rejects.toThrow();
  await expect(photo(ctx(a), room, message)).rejects.toThrow();
  expect(await excluded(a)).toContain(b);
  expect(await excluded(b)).toContain(a);
  expect(await ownBlocks(ctx(a))).toEqual([]);
  expect(await ownBlocks(ctx(b))).toEqual([a]);
  expect(await canOpenMember(ctx(a), b)).toBe(false);
  expect(await canOpenMember(ctx(b), a)).toBe(true);
  expect((await inbox(ctx(a), 0)).rooms).toEqual([]);
  expect((await inbox(ctx(b), 0)).rooms).toEqual([]);
  await mutateChat(ctx(b), { action: "block", user: a, enabled: false });
  expect(await photo(ctx(b), room, message)).toBe("private");
  expect(await excluded(a)).not.toContain(b);
  expect((await inbox(ctx(a), 0)).rooms).toHaveLength(1);
});
it("isolates wake topics by account", async () => {
  const first = await liveTopic(a);
  expect(await liveTopic(a)).toEqual(first);
  expect(await liveTopic(b)).not.toEqual(first);
});
it("requires visible messages and stores only one report without message content", async () => {
  const room = await start(true);
  await send(a, room, "private contents");
  const id = (await thread(ctx(b), room, 30)).messages[0]!.id;
  const report = { subject: { kind: "message", id, room }, reason: "spam" } as const;
  await expect(fileReport(ctx(c), report)).rejects.toThrow();
  await expect(fileReport(ctx(a), report)).rejects.toThrow();
  await fileReport(ctx(b), report);
  await fileReport(ctx(b), report);
  const reports = [...objects].filter(([k]) => k.startsWith("reports/"));
  expect(reports).toHaveLength(1);
  expect(reports[0]![1]).not.toContain("private contents");
});
it("isolates cloud libraries, detects simultaneous edits and rejects stale writes after clearing", async () => {
  const payload = JSON.stringify({
    lists: [],
    favorites: [],
    pins: [],
    saved: [],
    rewatches: {},
    goals: {},
    disabledEvents: [],
    dismissed: [],
    hiddenReviews: [],
    large: false,
    motion: false,
    hideWatched: false,
    muted: [],
    cover: "data:image/jpeg;base64,/9j/AA==",
    showcase: { key: crypto.randomUUID(), chosen: ["cover"] },
  });
  const first = await syncDevice(a, { payload, version: null });
  expect((await syncDevice(a))?.data?.cover).toBe(JSON.parse(payload).cover);
  await expect(
    syncDevice(a, {
      version: first!.version,
      payload: JSON.stringify({ ...JSON.parse(payload), cover: "https://example.org" }),
    }),
  ).rejects.toThrow();
  expect(await syncDevice(b)).toBeNull();
  expect(syncPlan(payload, null, first)).toBe("same");
  expect(syncPlan("x", payload, first)).toBe("upload");
  expect(syncPlan("x", "y", first)).toBe("conflict");
  expect(syncPlan("x", "x", first)).toBe("download");
  await expect(syncDevice(a, { payload, version: null })).rejects.toThrow();
  objects.set("profile/a", "foo");
  objects.set("private-backups/a", "bar");
  objects.set("profile/b", "keep");
  await eraseCopies(a);
  expect(objects.has("profile/a")).toBe(false);
  expect(objects.has("private-backups/a")).toBe(false);
  expect(objects.get("profile/b")).toBe("keep");
  expect(syncPlan(payload, null, await syncDevice(a))).toBe("conflict");
  await expect(syncDevice(a, { payload, version: first!.version })).rejects.toThrow();
});

it("uses the other person's portrait and the latest remaining message in both inboxes", async () => {
  const room = await start(true);
  await send(a, room, "Selam");
  expect((await inbox(ctx(a), 0)).rooms[0]).toMatchObject({
    peer: { id: b, photo: "/b.jpg" },
    preview: { mine: true, body: "Selam" },
    messages: [],
  });
  expect((await inbox(ctx(b), 0)).rooms[0]).toMatchObject({
    peer: { id: a, photo: "/a.jpg" },
    preview: { mine: false, body: "Selam" },
  });
  await send(b, room, "Merhaba");
  const last = (await thread(ctx(b), room, 30)).messages.at(-1)!;
  expect((await inbox(ctx(a), 0)).rooms[0]?.preview).toMatchObject({
    mine: false,
    body: "Merhaba",
    created: last.created,
  });
  await mutateChat(ctx(b), { action: "deleteMessage", room, message: last.id });
  expect((await inbox(ctx(a), 0)).rooms[0]?.preview?.body).toBe("Selam");
});
it("only relays calls between accepted, unblocked direct participants", async () => {
  const room = await start();
  await expect(callRecipient(ctx(a), room)).rejects.toThrow();
  await send(a, room, "hi");
  await expect(callRecipient(ctx(b), room)).rejects.toThrow();
  await accept(b, room);
  expect(await callRecipient(ctx(a), room)).toBe(b);
  expect(await callRecipient(ctx(b), room)).toBe(a);
  const view = await thread(ctx(b), room, 30);
  expect(view.portraits).toMatchObject({ a: "/a.jpg", b: "/b.jpg" });
  expect(view.peer?.id).toBe(a);
  await expect(callRecipient(ctx(c), room)).rejects.toThrow();
  const group = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    members: [b, c],
    name: "Group",
  });
  await expect(callRecipient(ctx(a), group)).rejects.toThrow();
  await mutateChat(ctx(a), { action: "block", user: b, enabled: true });
  await expect(callRecipient(ctx(b), room)).rejects.toThrow();
});
it("keeps room settings personal and stops receipts and calls when restricted", async () => {
  const room = await start(true);
  await send(a, room, "initial");
  for (const key of ["pinned", "quietCalls", "restricted"] as const)
    await mutateChat(ctx(b), { action: "roomOption", room, key, enabled: true });
  await send(a, room, "hello");
  const mine = await thread(ctx(b), room, 30);
  expect(mine).toMatchObject({ restricted: true, quietCalls: true, pinned: true, unread: 0 });
  expect((await inbox(ctx(a), 0)).rooms[0]).toMatchObject({
    restricted: false,
    quietCalls: false,
    pinned: false,
  });
  await expect(callRecipient(ctx(a), room)).rejects.toThrow();
  await mutateChat(ctx(b), { action: "readRoom", room, through: mine.messages.at(-1)!.id });
  expect((await thread(ctx(a), room, 30)).messages[0]?.seen).toBe(false);
  await mutateChat(ctx(b), { action: "roomOption", room, key: "restricted", enabled: false });
  expect(await callRecipient(ctx(a), room)).toBe(b);
  await mutateChat(ctx(b), { action: "roomOption", room, key: "hideSeen", enabled: true });
  await send(a, room, "second");
  const last = (await thread(ctx(b), room, 30)).messages.at(-1)!;
  await mutateChat(ctx(b), { action: "readRoom", room, through: last.id });
  expect((await thread(ctx(a), room, 30)).messages.at(-1)?.seen).toBe(false);
  await expect(
    mutateChat(ctx(c), { action: "roomOption", room, key: "pinned", enabled: true }),
  ).rejects.toThrow();
});
it("clears only my visible history, retaining later messages and the other person's attachments", async () => {
  const room = await start(true);
  await mutateChat(ctx(a), { action: "message", room, body: "old", photo: "image" });
  const through = (await thread(ctx(b), room, 30)).messages[0]!.id;
  await send(a, room, "new");
  await mutateChat(ctx(b), { action: "clearRoom", room, through });
  expect((await thread(ctx(b), room, 30)).messages.map((m) => m.body)).toEqual(["new"]);
  await expect(photo(ctx(b), room, through)).rejects.toThrow();
  expect(await photo(ctx(a), room, through)).toBe("image");
  expect((await thread(ctx(a), room, 30)).messages).toHaveLength(2);
});

it("separates inbox delivery from reading and rejects forged receipts", async () => {
  const room = await start(true);
  await send(a, room, "delivered?");
  const outgoing = async () => (await thread(ctx(a), room, 30)).messages[0]!;
  const through = (await outgoing()).id;
  const ack = { action: "delivered", room, through } as const;
  expect(await outgoing()).toMatchObject({ delivered: false, seen: false });
  expect((await inbox(ctx(b), 0)).rooms[0]?.deliveryThrough).toBe(through);
  await expect(mutateChat(ctx(a), ack)).rejects.toThrow();
  await expect(mutateChat(ctx(c), ack)).rejects.toThrow();
  await mutateChat(ctx(b), ack);
  expect(await outgoing()).toMatchObject({ delivered: true, seen: false });
  const received = (await inbox(ctx(b), 0)).rooms[0]!;
  expect(received.deliveryThrough).toBeUndefined();
  expect(received.unread).toBe(1);
  await mutateChat(ctx(b), { action: "readRoom", room, through });
  expect(await outgoing()).toMatchObject({ delivered: true, seen: true });
});
it("limits status events and delivery to authorized chats", async () => {
  const room = await start();
  await send(a, room, "request");
  await expect(statusRecipients(ctx(a), room)).rejects.toThrow();
  expect((await inbox(ctx(b), 0)).rooms[0]?.deliveryThrough).toBeUndefined();
  await accept(b, room);
  expect(await statusRecipients(ctx(a), room)).toEqual([b]);
  await expect(statusRecipients(ctx(c), room)).rejects.toThrow();
  await mutateChat(ctx(b), { action: "roomOption", room, key: "restricted", enabled: true });
  expect(await statusRecipients(ctx(a), room)).toEqual([]);
  expect((await inbox(ctx(b), 0)).rooms[0]?.deliveryThrough).toBeUndefined();
  await mutateChat(ctx(b), { action: "block", user: a, enabled: true });
  await expect(statusRecipients(ctx(a), room)).rejects.toThrow();
});
it("waits for every joined group recipient and omits blocked presence", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Films",
    members: [b, c],
  });
  await accept(b, room);
  expect(await statusRecipients(ctx(a), room)).toEqual([b]);
  await accept(c, room);
  await send(a, room, "hello");
  const msg = async () => (await thread(ctx(a), room, 30)).messages[0]!;
  const ack = { action: "delivered", room, through: (await msg()).id } as const;
  await mutateChat(ctx(b), ack);
  expect((await msg()).delivered).toBe(false);
  await mutateChat(ctx(c), ack);
  expect((await msg()).delivered).toBe(true);
  await mutateChat(ctx(c), { action: "block", user: a, enabled: true });
  expect(await statusRecipients(ctx(a), room)).toEqual([b]);
});

it("resolves a group share separately for every reader without storing post contents", async () => {
  const author = "00000000-0000-4000-8000-000000000003";
  const target = author + "_" + crypto.randomUUID();
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await accept(b, room);
  await accept(c, room);
  objects.set("posts/" + target, JSON.stringify({ body: "SECRET", photoCount: 1, spoiler: false }));
  const msg = { action: "message", room, body: "Watch this", target } as const;
  await expect(mutateChat(ctx(a, false, "private"), msg)).rejects.toThrow();
  await mutateChat(ctx(a, false, "accepted"), msg);
  const card = async (viewer: ReturnType<typeof ctx>) =>
    (await thread(viewer, room, 30)).messages[0]?.shared;
  expect(await card(ctx(b))).toMatchObject({ state: "open", body: "SECRET", photo: true });
  expect(await card(ctx(c, false, "private"))).toEqual({ state: "private", username: author });
  expect(await card(ctx(c, false, "pending"))).toEqual({ state: "pending", username: author });
  expect(await card(ctx(c, false, "accepted"))).toMatchObject({ state: "open", body: "SECRET" });
  expect(await card(ctx(b, false, "private"))).toEqual({ state: "private", username: author });
  expect((await inbox(ctx(c), 0)).rooms[0]?.preview).toMatchObject({
    body: "Watch this",
    shared: true,
  });
  for (const [path, value] of objects)
    if (path.startsWith("rooms/")) expect(value).not.toContain("SECRET");
  await mutateChat(ctx(c), { action: "block", user: author, enabled: true });
  expect(await card(ctx(c))).toEqual({ state: "unavailable" });
  objects.delete("posts/" + target);
  expect(await card(ctx(b))).toEqual({ state: "deleted" });
});
it("never attaches a post to an unaccepted message request", async () => {
  const room = await start();
  await expect(
    mutateChat(ctx(a), { action: "message", room, body: "hi", target: crypto.randomUUID() }),
  ).rejects.toThrow();
  expect((await thread(ctx(a), room, 30)).messages).toEqual([]);
});
it("removes just the reported message after checking its author", async () => {
  const { removeReportedMessage } = await import("@/lib/chat.server");
  const room = await start(true);
  await send(a, room, "first");
  const id = (await thread(ctx(b), room, 30)).messages[0]!.id;
  await send(a, room, "second");
  await expect(removeReportedMessage(room, id, b)).rejects.toThrow();
  await removeReportedMessage(room, id, a);
  expect((await thread(ctx(b), room, 30)).messages.map((m) => m.id)).not.toContain(id);
  expect((await thread(ctx(b), room, 30)).messages).toHaveLength(1);
});
it("allows batch picks by the poll owner and one open suggestion per member", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await accept(b, room);
  await mutateChat(ctx(a), { action: "poll", room, mode: "open" });
  const poll = (await thread(ctx(a), room, 30)).poll!.id;
  const batch = { room, poll, action: "addPollFilms" } as const;
  await expect(mutateChat(ctx(b), { ...batch, refs: ["one", "two"] })).rejects.toThrow();
  await expect(mutateChat(ctx(a), { ...batch, refs: ["one", "one"] })).rejects.toThrow();
  await mutateChat(ctx(a), { ...batch, refs: ["one", "two"] });
  await mutateChat(ctx(a), { room, poll, action: "suggest", ref: "three" });
  await mutateChat(ctx(b), { room, poll, action: "suggest", ref: "four" });
  await expect(
    mutateChat(ctx(b), { room, poll, action: "suggest", ref: "five" }),
  ).rejects.toThrow();
  await expect(
    mutateChat(ctx(a), { ...batch, refs: Array.from({ length: 7 }, (_, i) => String(i)) }),
  ).rejects.toThrow();
  await mutateChat(ctx(a), { room, poll, action: "startVote", duration: 5 });
  expect((await thread(ctx(b), room, 30)).poll?.options.map((o) => o.ref)).toEqual([
    "one",
    "two",
    "three",
    "four",
  ]);
});
it("allows only the poll author to edit and delete and keeps votes on retained films", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await accept(b, room);
  await mutateChat(ctx(b), { room, action: "poll", mode: "open" });
  const poll = (await thread(ctx(b), room, 30)).poll!.id;
  const del = { action: "deletePoll", room, poll } as const;
  await expect(mutateChat(ctx(a), del)).rejects.toThrow();
  await mutateChat(ctx(b), { room, poll, action: "pollMode", mode: "approval" });
  await mutateChat(ctx(b), { action: "addPollFilms", room, poll, refs: ["one", "two"] });
  await mutateChat(ctx(b), { action: "startVote", room, poll, duration: 5 });
  await mutateChat(ctx(a), { action: "vote", room, poll, ref: "one" });
  await mutateChat(ctx(b), { action: "vote", room, poll, ref: "two" });
  const edit = { action: "editPoll" as const, room, poll, refs: ["one", "three"], duration: 15 };
  await expect(mutateChat(ctx(a), edit)).rejects.toThrow();
  await expect(mutateChat(ctx(b), { ...edit, refs: ["one", "one"] })).rejects.toThrow();
  await mutateChat(ctx(b), edit);
  const after = await thread(ctx(b), room, 30);
  expect(after.poll?.choice).toBeNull();
  expect(after.poll?.options.map((o) => o.votes)).toEqual([1, 0]);
  expect(after.messages).toHaveLength(1);
  expect(after.messages[0]?.pollStart?.films?.map((f) => f.ref)).toEqual(["one", "three"]);
  await expect(mutateChat(ctx(a), del)).rejects.toThrow();
  await mutateChat(ctx(b), del);
  expect(await thread(ctx(a), room, 30)).toMatchObject({ messages: [], poll: null });
});

it("only the active group admin may delete the group, including outstanding invites", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Cinema",
    members: [b, c],
  });
  await accept(b, room);
  await send(a, room, "Hello");
  const deletion = { action: "deleteGroup", room } as const;
  for (const u of [b, c]) await expect(mutateChat(ctx(u), deletion)).rejects.toThrow();
  await mutateChat(ctx(a), deletion);
  for (const u of [a, b, c]) {
    await expect(thread(ctx(u), room, 30)).rejects.toThrow();
    expect((await inbox(ctx(u), 0)).rooms.some((r) => r.id === room)).toBe(false);
  }
  await expect(accept(c, room)).rejects.toThrow();
  await expect(send(b, room, "late")).rejects.toThrow();
  const direct = await start(true);
  await expect(mutateChat(ctx(a), { ...deletion, room: direct })).rejects.toThrow();
});

it("keeps group pictures admin-controlled and restores joined portraits after removal", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    name: "Movie club",
    group: true,
    members: [b, c],
  });
  await accept(b, room);
  const read = async (user: string) => (await inbox(ctx(user), 0)).rooms.find((r) => r.id === room);
  expect((await read(a))?.groupFaces?.map((p) => p.photo)).toEqual(["/b.jpg", "/a.jpg"]);
  const update = { action: "groupPhoto", room, photo: "data:image/jpeg;base64,/9j/2Q==" } as const;
  for (const user of [b, c, d]) await expect(mutateChat(ctx(user), update)).rejects.toThrow();
  await mutateChat(ctx(a), update);
  expect((await read(b))?.groupPhoto).toBe(update.photo);
  expect((await thread(ctx(b), room, 30)).groupPhoto).toBe(update.photo);
  expect((await read(c))?.groupPhoto).toBeUndefined();
  expect((await thread(ctx(c), room, 30)).portraits).toBeUndefined();
  await expect(mutateChat(ctx(b), { ...update, photo: null })).rejects.toThrow();
  await mutateChat(ctx(a), { ...update, photo: null });
  expect((await read(a))?.groupPhoto).toBeUndefined();
  expect((await thread(ctx(a), room, 30)).groupFaces).toEqual((await read(a))?.groupFaces);
  const direct = await start(true);
  await expect(mutateChat(ctx(a), { ...update, room: direct })).rejects.toThrow();
});
it("bootstraps empty devices without replacing nonempty or deleted libraries", async () => {
  const { libraryData, cloudJSON } = await import("@/lib/device-sync");
  const data = libraryData({
    lists: [],
    favorites: [],
    pins: [],
    saved: [],
    goals: {},
    rewatches: {},
    disabledEvents: [],
    dismissed: [],
    hiddenReviews: [],
    large: false,
    motion: false,
    hideWatched: false,
    muted: [],
    cover: "",
    autoSync: true,
    history: [],
    requested: {},
    recent: [],
    readEvents: [],
  });
  const empty = cloudJSON(data);
  expect(syncPlan(empty, null, null, empty)).toBe("idle");
  const film = {
    ref: "catalogue",
    title: "Dune",
    year: 2021,
    posterUrl: null,
    tmdbRef: "tmdb-438631",
  };
  const payload = cloudJSON({
    ...data,
    favorites: [film],
    lists: [{ name: "Sci-fi", films: [film] }],
  });
  const saved = await syncDevice(a, { payload, version: null });
  expect(saved?.data?.favorites[0]?.tmdbRef).toBe(film.tmdbRef);
  expect(syncPlan(empty, null, saved, empty)).toBe("download");
  expect(syncPlan(payload, null, saved, empty)).toBe("same");
  expect(syncPlan("other", null, saved, empty)).toBe("conflict");
  expect(syncPlan(empty, null, { version: "x", data: null }, empty)).toBe("conflict");
});

it("keeps history pages stable as messages arrive and searches earlier visible entries", async () => {
  const room = await start(true);
  await send(a, room, "older title");
  await send(b, room, "yesterday");
  await send(a, room, "today");
  const latest = await thread(ctx(b), room, 1);
  expect(latest.messages[0]?.body).toBe("today");
  await send(a, room, "new");
  const earlier = await thread(ctx(b), room, 2, { before: latest.before });
  expect(earlier.messages.map((m) => m.body)).toEqual(["older title", "yesterday"]);
  expect(earlier.before).toBeUndefined();
  expect((await thread(ctx(b), room, 1, { term: "older" })).messages[0]?.body).toBe("older title");
  await mutateChat(ctx(b), { room, action: "clearRoom", through: latest.messages[0]!.id });
  expect((await thread(ctx(b), room, 1, { term: "older" })).messages).toHaveLength(0);
  expect((await thread(ctx(a), room, 1, { term: "older" })).messages).toHaveLength(1);
});
it("keeps the poll tally on owner departure and limits group actions to eligible members", async () => {
  const room = await mutateChat(ctx(a), {
    action: "createRoom",
    group: true,
    name: "Group",
    members: [b, c],
  });
  await accept(b, room);
  const transfer = { action: "transferAdmin", room, user: c } as const;
  await expect(mutateChat(ctx(a), transfer)).rejects.toThrow();
  const index = (await inbox(ctx(a), 0)).rooms[0]!;
  expect(index.members.map((m) => m.username)).toContain("moviebuff");
  expect(index.members.map((m) => m.id)).not.toContain(c);
  await accept(c, room);
  await expect(mutateChat(ctx(b), transfer)).rejects.toThrow();
  await mutateChat(ctx(a), transfer);
  expect((await thread(ctx(a), room, 30)).admin).toBe(c);
  await mutateChat(ctx(b), { action: "groupFilm", room, ref: "film" });
  const remove = { action: "removeGroupFilm", room, ref: "film" } as const;
  await expect(mutateChat(ctx(a), remove)).rejects.toThrow();
  await mutateChat(ctx(c), remove);
  expect((await thread(ctx(b), room, 30)).films).toHaveLength(0);
  expect(
    (await thread(ctx(b), room, 30, { term: "Başlangıç", aliases: ["film"] })).messages,
  ).toHaveLength(1);
  await mutateChat(ctx(b), { action: "poll", room, mode: "closed" });
  const poll = (await thread(ctx(b), room, 30)).poll!.id;
  await mutateChat(ctx(b), { action: "addPollFilms", room, poll, refs: ["one", "two"] });
  await mutateChat(ctx(b), { action: "startVote", room, poll, duration: 10 });
  await mutateChat(ctx(a), { action: "vote", room, poll, ref: "two" });
  await mutateChat(ctx(b), { action: "leave", room });
  const view = await thread(ctx(a), room, 30);
  expect(view.poll).toBeNull();
  expect(view.messages.at(-1)?.pollStart?.films?.map((f) => f.votes)).toEqual([0, 1]);
});

it("pages long rooms without downloading archived bodies on ordinary opens and sends", async () => {
  const room = await start(true);
  const body = (i: number) => (i === 45 ? "interstellar-orbit" : "entry " + i);
  for (let i = 1; i <= 165; i++) await send(a, room, body(i));
  const keys = () => [...objects.keys()].filter((k) => k.startsWith("history/" + room + "/"));
  const original = keys();
  expect(original).toHaveLength(2);
  const saved = original.map((k) => objects.get(k)!);
  // Fail closed if a hot path attempts to fetch an old segment.
  original.forEach((k) => objects.delete(k));
  await send(b, room, "reply");
  const recent = await thread(ctx(b), room, 30);
  expect(recent.messages).toHaveLength(30);
  expect(recent.total).toBe(166);
  expect((await inbox(ctx(b), 0)).rooms[0]?.unread).toBe(165);
  original.forEach((k, i) => objects.set(k, saved[i]!));
  const all = [...recent.messages];
  let cursor = recent.before;
  while (cursor) {
    const older = await thread(ctx(b), room, 30, { before: cursor });
    all.unshift(...older.messages);
    cursor = older.before;
  }
  expect(all.map((m) => m.body)).toEqual([
    ...Array.from({ length: 165 }, (_, i) => body(i + 1)),
    "reply",
  ]);
  await mutateChat(ctx(b), { action: "readRoom", room, through: all[61]!.id });
  expect((await inbox(ctx(b), 0)).rooms[0]?.unread).toBe(103);
  await mutateChat(ctx(b), { action: "clearRoom", room, through: all[79]!.id });
  expect((await thread(ctx(b), room, 30)).total).toBe(86);
  expect((await thread(ctx(b), room, 30, { term: "interstellar-orbit" })).messages).toHaveLength(0);
  expect((await thread(ctx(a), room, 30, { term: "interstellar-orbit" })).messages[0]?.id).toBe(
    all[44]!.id,
  );
  expect(keys()).toEqual(original);
  await mutateChat(ctx(a), { action: "deleteMessage", room, message: all[44]!.id });
  expect(keys()).toContain(original[1]);
  expect(keys()).not.toContain(original[0]);
  expect((await thread(ctx(a), room, 30, { term: "interstellar-orbit" })).messages).toHaveLength(0);
  expect((await thread(ctx(a), room, 30)).total).toBe(165);
});

it("keeps older unsegmented conversations readable and upgrades only on the next write", async () => {
  const room = await start(true);
  await send(a, room, "legacy");
  const path = [...objects.keys()]
    .filter((k) => k.startsWith("rooms/" + room + "/"))
    .sort()
    .at(-1)!;
  const legacy = JSON.parse(objects.get(path)!);
  delete legacy.archive;
  legacy.messages = Array.from({ length: 100 }, (_, i) => ({
    ...legacy.messages[0],
    seq: i + 1,
    id: "old-" + i,
  }));
  legacy.seq = 100;
  objects.set(path, JSON.stringify(legacy));
  expect((await thread(ctx(b), room, 30)).total).toBe(100);
  expect(objects.get(path)).toBe(JSON.stringify(legacy));
  await send(a, room, "first update");
  expect((await thread(ctx(b), room, 30)).total).toBe(101);
  expect((await thread(ctx(b), room, 30, { before: 31 })).messages[0]?.id).toBe("old-0");
});

it("counts unread messages outside page one without marking them read or counting muted rooms", async () => {
  for (let i = 0; i < 11; i++) {
    const user = "sender" + String(i).padStart(2, "0");
    const room = await mutateChat(ctx(user, true), {
      action: "createRoom",
      group: false,
      name: "",
      members: [b],
    });
    await send(user, room, "hello");
  }
  const first = await inbox(ctx(b), 0);
  expect(first.rooms).toHaveLength(10);
  expect(await unreadCount(ctx(b))).toBe(11);
  const last = (await inbox(ctx(b), 10)).rooms[0]!;
  expect(last.unread).toBe(1);
  await mutateChat(ctx(b), { action: "muteRoom", room: last.id, muted: true });
  expect(await unreadCount(ctx(b))).toBe(10);
});
it("delivers replies and read state to a freshly opened second client", async () => {
  const room = await start(true);
  await send(a, room, "First device");
  const received = (await thread(ctx(b), room, 30)).messages.at(-1)!;
  expect(received.body).toBe("First device");
  await mutateChat(ctx(b), { action: "readRoom", room, through: received.id });
  await mutateChat(ctx(b), { action: "message", room, body: "Second device", reply: received.id });
  const fresh = await thread(ctx(a), room, 30);
  expect(fresh.messages[0]?.seen).toBe(true);
  expect(fresh.messages[1]).toMatchObject({ body: "Second device", reply: received.id });
});
