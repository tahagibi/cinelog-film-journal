import { closeMatch } from "./journal";
import { retiredFilm } from "./retired-films";
import { excluded, ownBlocks, setBlock } from "./blocks.server";
import { wake } from "./live.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Room, Member, Message, Poll } from "./social";
import type { FilmLite } from "./types";
import type { ChatAction } from "./chat.functions";
import { RevisionConflict, ready, snapshot, put, remove, get, list } from "./chat-storage.server";

type Context = { userId: string; supabase: SupabaseClient<Database> };
type Access = {
  pinned?: boolean;
  restricted?: boolean;
  quietCalls?: boolean;
  hideSeen?: boolean;
  cleared?: number;
  delivered?: number;
  receipt?: number;
  joined: number | null;
  read: number;
  muted: boolean;
};
type Entry = Omit<Message, "author" | "reactions" | "photo" | "shared"> & {
  reference?: import("./shared-post.server").Reference;
  seq: number;
  by: string;
  reactions: Record<string, string>;
  photo: boolean;
};
type Chat = {
  groupPhoto?: string;
  id: string;
  name: string;
  group: boolean;
  admin: string;
  people: Record<string, Access>;
  seq: number;
  messages: Entry[];
  archive?: Segment[];
  sent: boolean;
  declined: boolean;
  changed: string;
  films: Room["films"];
  poll: Poll | null;
  votes: Record<string, string>;
};
// Older documents may still carry a "blocked" list. It is ignored: blocks live in the database.
type Prefs = { requests: boolean; invites: boolean };
const defaults: Prefs = { requests: true, invites: true };
const access = (joined: number | null): Access => ({ joined, read: joined ?? 0, muted: false });
const settings = (id: string) => snapshot<Prefs>("preferences/" + id);
type Segment = {
  key: string;
  start: number;
  end: number;
  authors: Record<string, { count: number; last: number; id: string }>;
};
const batchSize = 50;
function displayable(m: Entry) {
  return !!(m.body || m.photo || m.reference || (m.film && !retiredFilm(m.film.ref)));
}
function describeSegment(key: string, rows: Entry[]): Segment {
  const authors: Segment["authors"] = Object.create(null);
  for (const m of rows)
    if (displayable(m))
      authors[m.by] = { count: (authors[m.by]?.count ?? 0) + 1, last: m.seq, id: m.id };
  return { key, start: rows[0]!.seq, end: rows.at(-1)!.seq, authors };
}

// Point updates keep the other pages immutable. Receipts and replies only need a lookup.
const openedPage = new WeakMap<Chat, { page: Segment; source: string }>();
async function locate(c: Chat, matches: (m: Entry) => boolean) {
  if (c.messages.some(matches)) return;
  for (const page of [...(c.archive ?? [])].reverse()) {
    const rows = await get<Entry[]>(page.key);
    if (!rows.some(matches)) continue;
    openedPage.set(c, { page, source: JSON.stringify(rows) });
    c.messages.unshift(...rows);
    return;
  }
}

// The revision is the only publish point. Older rooms without an archive upgrade on write.
// A stale writer can never overwrite another writer's immutable message pages.
async function roomState(id: string) {
  const doc = await snapshot<Chat>("rooms/" + id);
  const original = doc.value?.archive ?? [];
  return {
    value: doc.value,
    async commit(next: Chat) {
      const pages = [...(next.archive ?? [])];
      const rows = next.messages.slice();
      const created: string[] = [];
      let publishing = false;
      try {
        const opened = openedPage.get(next);
        if (opened) {
          const { page, source } = opened;
          const length = rows.findIndex((m) => m.seq > page.end);
          const part = rows.splice(0, length === -1 ? rows.length : length);
          if (JSON.stringify(part) !== source) {
            pages.splice(pages.indexOf(page), 1);
            if (part.length) {
              const key = "history/" + id + "/" + crypto.randomUUID();
              await put(key, part);
              created.push(key);
              pages.push(describeSegment(key, part));
            }
          }
        }
        while (rows.length >= batchSize * 2) {
          const part = rows.splice(0, batchSize);
          const key = "history/" + id + "/" + crypto.randomUUID();
          await put(key, part);
          created.push(key);
          pages.push(describeSegment(key, part));
        }
        pages.sort((a, b) => a.start - b.start);
        publishing = true;
        await doc.commit({ ...next, archive: pages, messages: rows });
      } catch (err) {
        // A transport error during publish may have occurred after the write succeeded.
        if (!publishing || err instanceof RevisionConflict)
          await Promise.allSettled(created.map(remove));
        throw err;
      }
      const live = new Set(pages.map((p) => p.key));
      await Promise.allSettled(original.filter((p) => !live.has(p.key)).map((p) => remove(p.key)));
    },
  };
}

async function expand(c: Chat, pages: Segment[]) {
  if (!pages.length) return;
  const selected = new Set(pages);
  for (let i = 0; i < pages.length; i += 6) {
    const data = await Promise.all(pages.slice(i, i + 6).map((p) => get<Entry[]>(p.key)));
    for (const part of data) c.messages.push(...part);
  }
  c.messages.sort((a, b) => a.seq - b.seq);
  c.archive = c.archive?.filter((p) => !selected.has(p)) ?? [];
}

// Only read pages intersecting a visibility/read boundary or the requested cursor.
// Full-text and media filters may need to inspect older bodies.
async function windowFor(c: Chat, me: string, limit: number, filter: WindowFilter = {}) {
  if (!c.archive?.length) return;
  const p = c.people[me]!;
  const floor = Math.max(p.cleared ?? 0, p.joined ?? 0);
  if (c.group && p.joined === null) return;
  const pages = c.archive.filter((s) => s.end > floor);
  const need = new Set(pages.filter((s) => [floor, p.read].some((n) => n >= s.start && n < s.end)));
  const before = filter.before ?? Infinity;
  const scan = !!filter.term || (!!filter.kind && filter.kind !== "all");
  let count = c.messages.filter(
    (m) => m.seq < before && visible(c, me, m) && displayable(m),
  ).length;
  for (const page of pages.reverse()) {
    if (page.start >= before) continue;
    if (!scan && count > limit) break;
    need.add(page);
    if (page.end < before && page.start > floor)
      for (const author of Object.values(page.authors)) count += author.count;
  }
  await expand(c, [...need]);
}
function archivedStats(c: Chat, me: string) {
  const p = c.people[me]!;
  let total = 0,
    unread = 0,
    last = 0,
    id = "";
  if (p.joined !== null)
    for (const page of c.archive ?? []) {
      if (page.end <= Math.max(p.joined, p.cleared ?? 0)) continue;
      for (const [by, entry] of Object.entries(page.authors)) {
        total += entry.count;
        if (by !== me && entry.last > p.read) {
          unread += entry.count;
          if (entry.last > last && entry.last > (p.delivered ?? 0)) {
            last = entry.last;
            id = entry.id;
          }
        }
      }
    }
  return { total, unread, id };
}

const index = (user: string, id: string) => "inbox/" + user + "/" + id;
const asset = (room: string, id: string) => "images/" + room + "/" + id;
function requireAccess(ok: unknown): asserts ok {
  if (!ok) throw Error("Chat unavailable");
}
async function profiles(ctx: Context, ids: string[], portraits = false) {
  const people = new Map<string, Member>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 40) {
    const table = ctx.supabase.from("profiles");
    const batch = unique.slice(i, i + 40);
    const { data, error } = portraits
      ? await table.select("user_id,username,display_name,avatar_url").in("user_id", batch)
      : await table.select("user_id,username,display_name").in("user_id", batch);
    requireAccess(!error && data);
    for (const p of data)
      people.set(p.user_id, {
        id: p.user_id,
        name: p.display_name,
        username: p.username,
        photo: "avatar_url" in p && typeof p.avatar_url === "string" ? p.avatar_url : null,
      });
  }
  return people;
}
async function pair(me: string, other: string) {
  const [blocked, b] = await Promise.all([excluded(me), settings(other)]);
  requireAccess(!blocked.has(other));
  return b.value ?? defaults;
}
async function film(ctx: Context, ref: string): Promise<FilmLite> {
  if (ref.startsWith("tmdb-")) {
    const { movieDetails } = await import("./tmdb.server");
    const d = await movieDetails(ref.slice(5));
    return { ref, title: d.title, year: d.year, posterUrl: d.poster_url };
  }
  const { data } = await ctx.supabase
    .from("films")
    .select("title,year,poster_url")
    .eq("source", "tmdb")
    .eq("id", ref)
    .maybeSingle();
  requireAccess(data);
  return { ref, title: data.title, year: data.year, posterUrl: data.poster_url };
}
function state(c: Chat, me: string): Room["state"] {
  if (c.people[me]?.joined === null) return "request";
  if (!c.group && Object.values(c.people).some((p) => p.joined === null)) return "waiting";
  return "active";
}
function other(c: Chat, me: string) {
  return Object.keys(c.people).find((id) => id !== me)!;
}
function visible(c: Chat, me: string, m: Entry) {
  const p = c.people[me];
  return (
    !!p &&
    m.seq > (p.cleared ?? 0) &&
    (p.joined === null ? !c.group && m.seq === 1 : m.seq > p.joined)
  );
}
function faces(c: Chat, me: string, blocked: ReadonlySet<string>) {
  if (!c.group || c.groupPhoto || state(c, me) !== "active") return [];
  return Object.keys(c.people)
    .filter((id) => c.people[id]?.joined != null && !blocked.has(id))
    .sort((a, b) => Number(a === me) - Number(b === me))
    .slice(0, 2);
}
type WindowFilter = {
  before?: number | undefined;
  term?: string | undefined;
  kind?: string | undefined;
  aliases?: string[] | undefined;
};
function project(
  c: Chat,
  me: string,
  people: Map<string, Member>,
  limit: number,
  blocked: ReadonlySet<string>,
  filter: WindowFilter = {},
): Room {
  const p = c.people[me]!;
  const status = state(c, me);
  const active = status === "active";
  const member = (id: string): Member =>
    people.get(id) ?? { id, username: "?", name: "—", photo: null };
  const entries = c.messages
    .filter((m) => visible(c, me, m))
    .map((m) => (m.film && retiredFilm(m.film.ref) ? { ...m, film: null } : m))
    .filter((m) => m.body || m.photo || m.film || m.reference);
  const options = c.poll?.options.filter((o) => !retiredFilm(o.ref)) ?? [];
  // Only summarize entries visible to this member. Never return the photo payload.
  const latest = !limit ? entries.at(-1) : undefined;
  const partner = c.group ? undefined : c.people[other(c, me)];
  const older = archivedStats(c, me);
  const pending =
    active && !p.restricted && !partner?.restricted && !limit
      ? (entries.filter((m) => m.by !== me && m.seq > Math.max(p.delivered ?? 0, p.read)).at(-1) ??
        (older.id ? { id: older.id } : undefined))
      : undefined;
  function delivered(m: Entry) {
    if (!active || m.by !== me) return false;
    const recipients = Object.entries(c.people).filter(
      ([id, x]) => id !== me && x.joined !== null && x.joined < m.seq,
    );
    return (
      recipients.length > 0 &&
      recipients.every(([, x]) => Math.max(x.delivered ?? 0, x.receipt ?? x.read) >= m.seq)
    );
  }
  const aliases = new Set(filter.aliases);
  const page = limit
    ? entries.filter((m) => {
        if (filter.before && m.seq >= filter.before) return false;
        if (!active) return true;
        if (
          (filter.kind === "films" && !m.film) ||
          (filter.kind === "photos" && !m.photo) ||
          (filter.kind === "media" && !m.film && !m.photo)
        )
          return false;
        const term = filter.term?.trim();
        return (
          !term ||
          closeMatch(m.body, term) ||
          closeMatch(member(m.by).username, term) ||
          (m.film && (aliases.has(m.film.ref) || closeMatch(m.film.title, term))) ||
          m.pollStart?.films?.some((f) => aliases.has(f.ref) || closeMatch(f.title, term))
        );
      })
    : [];
  const chunk = page.slice(-limit);
  const messages: Message[] = limit
    ? chunk.map((m) => ({
        ...(m.watchlistAdded ? { watchlistAdded: true } : {}),
        ...(m.pollStart ? { pollStart: m.pollStart } : {}),
        id: m.id,
        created: m.created,
        body: m.body,
        author: { ...member(m.by), photo: null },
        photo: active && m.photo ? m.id : null,
        film: active ? m.film : null,
        reply: active ? m.reply : null,
        reactions: Object.values(m.reactions),
        delivered: delivered(m),
        seen:
          active && !c.group && m.by === me && (partner?.receipt ?? partner?.read ?? 0) >= m.seq,
      }))
    : [];
  return {
    ...(page.length > limit && chunk[0] ? { before: chunk[0].seq } : {}),
    ...(active && limit && !filter.before && filter.term
      ? {
          filmRefs: [
            ...new Set(
              entries.flatMap((m) =>
                m.film ? [m.film.ref] : (m.pollStart?.films?.map((f) => f.ref) ?? []),
              ),
            ),
          ],
        }
      : {}),
    ...(active && limit && c.group
      ? { invited: Object.keys(c.people).filter((id) => c.people[id]!.joined === null) }
      : {}),
    ...(pending ? { deliveryThrough: pending.id } : {}),
    ...(!c.group ? { peer: member(other(c, me)) } : {}),
    ...(latest
      ? {
          preview: {
            ...(latest.watchlistAdded ? { watchlistAdded: true } : {}),
            ...(latest.pollStart
              ? { pollStart: { id: latest.pollStart.id, count: latest.pollStart.count } }
              : {}),
            shared: !!latest.reference,
            mine: latest.by === me,
            sender: member(latest.by).name,
            body: Array.from(latest.body.replace(/\s+/g, " ").trim()).slice(0, 120).join(""),
            photo: active && latest.photo,
            filmRef: active ? (latest.film?.ref ?? null) : null,
            film: active ? (latest.film?.title ?? null) : null,
            created: latest.created,
          },
        }
      : {}),
    id: c.id,
    admin: c.admin,
    group: c.group,
    ...(active && c.group
      ? c.groupPhoto
        ? { groupPhoto: c.groupPhoto }
        : {
            groupFaces: faces(c, me, blocked).map((id) => {
              const { name, photo } = member(id);
              return { name, photo };
            }),
          }
      : {}),
    state: status,
    name: c.group ? c.name : member(other(c, me)).name + " · @" + member(other(c, me)).username,
    members:
      active && limit
        ? Object.keys(c.people).map(member)
        : active && c.group
          ? Object.keys(c.people)
              .filter((id) => c.people[id]!.joined !== null && !blocked.has(id))
              .map((id) => ({ ...member(id), photo: null }))
          : [{ ...member(c.admin), photo: null }],
    muted: p.muted,
    pinned: !!p.pinned,
    restricted: !!p.restricted,
    quietCalls: !!p.quietCalls,
    hideSeen: !!p.hideSeen,
    unread: p.restricted
      ? 0
      : status === "request"
        ? 1
        : older.unread + entries.filter((m) => m.by !== me && m.seq > p.read).length,
    messages,
    films:
      active && limit
        ? c.films
            .filter((f) => !retiredFilm(f.ref))
            .map((f) => ({ ...f, username: people.get(f.by)?.username ?? null }))
        : [],
    poll:
      active && limit && c.poll && (options.length || !c.poll.options.length)
        ? { ...c.poll, options, choice: options.find((o) => o.ref === c.votes[me])?.ref ?? null }
        : null,
    total: older.total + entries.length,
    changed: c.changed,
  };
}
function accessibleRoom(c: Chat | null, me: string, blocked: Set<string>): c is Chat {
  return (
    !!c &&
    !!c.people[me] &&
    !c.declined &&
    !!(c.group || c.admin === me || c.sent) &&
    (c.group || !blocked.has(other(c, me)))
  );
}

// Count only. Do not hydrate profiles, send previews or acknowledge delivery for unseen pages.
export async function unreadCount(ctx: Context) {
  const me = ctx.userId;
  if (!(await ready())) return 0;
  const blocked = await excluded(me);
  const seen = new Set<string>();
  let count = 0;
  for (let offset = 0; ; offset += 10) {
    const ids = await list("inbox/" + me, 10, offset, "name");
    const counts = await Promise.all(
      ids.map(async (id) => {
        if (seen.has(id)) return 0;
        seen.add(id);
        const { value: c } = await roomState(id);
        if (!accessibleRoom(c, me, blocked)) return 0;
        const p = c.people[me]!;
        if (p.muted || p.restricted) return 0;
        if (state(c, me) === "request") return 1;
        await windowFor(c, me, 0);
        return (
          archivedStats(c, me).unread +
          c.messages.filter(
            (m) => m.by !== me && m.seq > p.read && visible(c, me, m) && displayable(m),
          ).length
        );
      }),
    );
    count += counts.reduce((a, b) => a + b, 0);
    if (ids.length < 10) return count;
  }
}

export async function inbox(ctx: Context, offset: number) {
  const me = ctx.userId;
  const empty = {
    rooms: [] as Room[],
    next: null as number | null,
    settings: { requests: true, invites: true, blocked: [] as Member[] },
  };
  const mine = await ownBlocks(ctx);
  if (!(await ready())) {
    if (!mine.length) return empty;
    const people = await profiles(ctx, mine);
    return { ...empty, settings: { ...empty.settings, blocked: [...people.values()] } };
  }
  const prefs = (await settings(me)).value ?? defaults;
  const blocked = await excluded(me);
  const ids = await list("inbox/" + me, 10, offset, "updated_at");
  const batch = await Promise.all(ids.map((id) => roomState(id)));
  const chats = batch.map((d) => d.value).filter((c): c is Chat => accessibleRoom(c, me, blocked));
  await Promise.all(chats.map((c) => windowFor(c, me, 0)));
  const peers = new Set(chats.filter((c) => !c.group).map((c) => other(c, me)));
  for (const c of chats) for (const id of faces(c, me, blocked)) peers.add(id);
  const extra = [
    ...mine,
    ...chats.flatMap((c) =>
      c.group
        ? [
            ...(state(c, me) === "active"
              ? Object.keys(c.people).filter(
                  (id) => c.people[id]!.joined !== null && !blocked.has(id),
                )
              : []),
            c.admin,
            c.messages.filter((m) => visible(c, me, m)).at(-1)?.by ?? c.admin,
          ]
        : [me],
    ),
  ];
  const [people, portraits] = await Promise.all([
    profiles(
      ctx,
      extra.filter((id) => !peers.has(id)),
    ),
    profiles(ctx, [...peers], true),
  ]);
  for (const [id, person] of portraits) people.set(id, person);
  const rooms = chats.map((c) => project(c, me, people, 0, blocked));
  return {
    rooms,
    next: ids.length === 10 ? offset + 10 : null,
    settings: {
      requests: prefs.requests,
      invites: prefs.invites,
      blocked: mine.flatMap((id) => people.get(id) ?? []),
    },
  };
}
async function authorized(ctx: Context, id: string) {
  const doc = await roomState(id);
  const c = doc.value;
  requireAccess(c && !c.declined && c.people[ctx.userId]);
  if (!c.group) {
    requireAccess(c.sent || c.admin === ctx.userId);
    await pair(ctx.userId, other(c, ctx.userId));
  }
  return { c, commit: doc.commit };
}
export async function thread(ctx: Context, id: string, limit: number, filter: WindowFilter = {}) {
  requireAccess(await ready());
  const { c } = await authorized(ctx, id);
  await windowFor(c, ctx.userId, limit, filter);
  const ids = Object.keys(c.people);
  if (!c.group || state(c, ctx.userId) === "active")
    ids.push(
      ...c.messages
        .filter((m) => visible(c, ctx.userId, m))
        .filter((m) => !filter.before || m.seq < filter.before)
        .slice(filter.term || (filter.kind && filter.kind !== "all") ? 0 : -limit)
        .map((m) => m.by),
    );
  if (c.group && state(c, ctx.userId) === "active") ids.push(...c.films.map((f) => f.by));
  const [people, blocked] = await Promise.all([
    profiles(ctx, ids, true),
    c.group && !c.groupPhoto ? excluded(ctx.userId) : new Set<string>(),
  ]);
  const view = project(c, ctx.userId, people, limit, blocked, filter);
  if (view.state === "active") {
    const refs = new Map(
      c.messages
        .filter((m) => m.reference && visible(c, ctx.userId, m))
        .map((m) => [m.id, m.reference!]),
    );
    if (refs.size) {
      const { resolveShares } = await import("./shared-post.server");
      const cards = await resolveShares(
        ctx,
        view.messages.flatMap((m) => refs.get(m.id) ?? []),
      ).catch(() => null);
      for (const m of view.messages) {
        const ref = refs.get(m.id);
        if (ref) m.shared = cards?.get(ref.target) ?? { state: "unavailable" };
      }
    }
  }
  if (c.group && view.state !== "active") return view;
  return { ...view, portraits: Object.fromEntries([...people].map(([id, m]) => [id, m.photo])) };
}
export async function photo(ctx: Context, id: string, message: string) {
  requireAccess(await ready());
  const { c } = await authorized(ctx, id);
  await locate(c, (m) => m.id === message);
  requireAccess(
    state(c, ctx.userId) === "active" &&
      c.messages.some((m) => m.id === message && m.photo && visible(c, ctx.userId, m)),
  );
  return get<string>(asset(id, message));
}
async function create(ctx: Context, a: Extract<ChatAction, { action: "createRoom" }>) {
  const me = ctx.userId,
    ids = [...new Set(a.members)];
  requireAccess(!ids.includes(me) && (a.group ? ids.length >= 2 && a.name : ids.length === 1));
  const all = [me, ...ids];
  requireAccess((await profiles(ctx, all)).size === all.length);
  const id = a.group ? crypto.randomUUID() : [...all].sort().join("_");
  const doc = await roomState(id);
  const blocked = await excluded(me);
  const people: Chat["people"] = { [me]: access(0) };
  for (const uid of ids) {
    const theirs = (await settings(uid)).value ?? defaults;
    requireAccess(!blocked.has(uid));
    if (doc.value && (doc.value.admin === me || (doc.value.sent && !doc.value.declined))) {
      requireAccess(!doc.value.declined && doc.value.people[me]);
      return id;
    }
    if (a.group) {
      requireAccess(theirs.invites);
      people[uid] = access(null);
    } else {
      const { data, error } = await ctx.supabase
        .from("follows")
        .select("status")
        .eq("follower_id", uid)
        .eq("following_id", me)
        .eq("status", "accepted")
        .maybeSingle();
      requireAccess(!error && (data || theirs.requests));
      people[uid] = access(data ? 0 : null);
    }
  }
  const chat: Chat = {
    id,
    name: a.name,
    people,
    group: a.group,
    admin: me,
    messages: [],
    sent: false,
    declined: false,
    seq: 0,
    changed: new Date().toISOString(),
    films: [],
    poll: null,
    votes: {},
  };
  await Promise.all(all.map((uid) => put(index(uid, id), {}, true)));
  await doc.commit(chat);
  if (chat.group) await wake(all, "chat");
  return id;
}

function pollCard(p: Poll) {
  return {
    id: p.id,
    count: p.options.length,
    films: p.options.map(({ ref, title, posterUrl, year, votes }) => ({
      ref,
      title,
      posterUrl,
      year,
      votes,
    })),
  };
}
async function groupChange(ctx: Context, c: Chat, a: ChatAction) {
  const me = ctx.userId;
  requireAccess(c.group && state(c, me) === "active");
  if (a.action === "groupPhoto") {
    requireAccess(me === c.admin);
    if (a.photo) c.groupPhoto = a.photo;
    else delete c.groupPhoto;
    return;
  }
  if (a.action === "transferAdmin") {
    requireAccess(me === c.admin && a.user !== me && c.people[a.user]?.joined != null);
    c.admin = a.user;
  } else if (a.action === "removeGroupFilm") {
    const film = c.films.find((f) => f.ref === a.ref);
    requireAccess(film && (film.by === me || c.admin === me));
    c.films = c.films.filter((f) => f.ref !== a.ref);
  } else if (a.action === "invite") {
    requireAccess(
      me === c.admin &&
        Object.values(c.people).filter((p) => p.joined !== null).length < 10 &&
        Object.values(c.people).filter((p) => p.joined === null).length < 9,
    );
    const { data } = await ctx.supabase
      .from("profiles")
      .select("user_id")
      .eq("username", a.username)
      .maybeSingle();
    requireAccess(data && !c.people[data.user_id] && (await pair(me, data.user_id)).invites);
    c.people[data.user_id] = access(null);
    await put(index(data.user_id, c.id), {}, true);
  } else if (a.action === "removeMember" || a.action === "leave") {
    const uid = a.action === "leave" ? me : a.user;
    requireAccess(c.people[uid] && (a.action === "leave" || (me === c.admin && uid !== me)));
    delete c.people[uid];
    if (uid === c.admin) {
      const next = Object.keys(c.people).find((id) => c.people[id]!.joined !== null);
      if (next) c.admin = next;
      else c.declined = true;
    }
    if (c.poll?.owner === uid) {
      const previous = c.poll;
      const card = c.messages.find((m) => m.pollStart?.id === previous.id);
      if (card) card.pollStart = pollCard(previous);
      c.poll = null;
      c.votes = {};
    }
    delete c.votes[uid];
    if (c.poll?.phase === "voting" && c.poll.end && Date.parse(c.poll.end) > Date.now()) {
      for (const option of c.poll.options)
        option.votes = Object.values(c.votes).filter((ref) => ref === option.ref).length;
    }
  } else if (a.action === "groupFilm") {
    requireAccess(!c.films.some((f) => f.ref === a.ref));
    const added = await film(ctx, a.ref);
    c.films.push({ ...added, by: me, watched: false });
    // One room revision for both the list item and its timeline event.
    c.changed = new Date().toISOString();
    c.messages.push({
      id: crypto.randomUUID(),
      seq: ++c.seq,
      by: me,
      created: c.changed,
      watchlistAdded: true,
      body: "",
      film: added,
      reply: null,
      photo: false,
      reactions: {},
    });
  } else if (a.action === "watched") {
    const f = c.films.find((f) => f.ref === a.ref);
    requireAccess(f);
    f.watched = a.watched;
  } else if (a.action === "deletePoll") {
    const current = c.poll?.id === a.poll;
    const card = c.messages.find((m) => m.pollStart?.id === a.poll);
    requireAccess(
      current ? c.poll?.owner === me : !!card && card.by === me && visible(c, me, card),
    );
    if (current) {
      c.poll = null;
      c.votes = {};
    }
    c.messages = c.messages.filter((m) => m.pollStart?.id !== a.poll);
  } else if (a.action === "poll") {
    requireAccess(!c.poll || (!!c.poll.end && Date.parse(c.poll.end) <= Date.now()));
    // Freeze totals before the next draft replaces the finished poll.
    const previous = c.poll;
    if (previous) {
      const card = c.messages.find((m) => m.pollStart?.id === previous.id);
      if (card) card.pollStart = pollCard(previous);
    }
    c.poll = {
      id: crypto.randomUUID(),
      mode: a.mode,
      owner: me,
      options: [],
      phase: "draft",
      end: null,
      choice: null,
    };
    c.votes = {};
  } else {
    const p = c.poll;
    requireAccess(p && "poll" in a && p.id === a.poll);
    const owner = p.owner === me;
    const approved = p.options.filter((o) => o.approved);
    if (a.action === "pollMode") {
      requireAccess(owner && p.phase === "draft");
      p.mode = a.mode;
      return;
    }
    if (a.action === "editPoll") {
      const refs = new Set(a.refs);
      requireAccess(
        owner &&
          p.phase === "voting" &&
          p.end &&
          Date.parse(p.end) > Date.now() &&
          refs.size === a.refs.length &&
          refs.size >= 2 &&
          refs.size <= 10,
      );
      const options = await Promise.all(
        a.refs.map(
          async (ref) =>
            p.options.find((o) => o.ref === ref) ?? {
              ...(await film(ctx, ref)),
              by: me,
              approved: true,
              votes: 0,
            },
        ),
      );
      requireAccess(Date.parse(p.end) > Date.now());
      for (const [member, ref] of Object.entries(c.votes))
        if (!refs.has(ref)) delete c.votes[member];
      p.options = options;
      if (a.duration) p.end = new Date(Date.now() + a.duration * 60000).toISOString();
      const card = c.messages.find((m) => m.pollStart?.id === p.id);
      if (card) card.pollStart = pollCard(p);
      return;
    }
    if (a.action === "vote") {
      requireAccess(
        p.phase === "voting" &&
          p.end &&
          Date.parse(p.end) > Date.now() &&
          approved.some((o) => o.ref === a.ref),
      );
      if (a.withdraw) {
        requireAccess(c.votes[me] === a.ref);
        delete c.votes[me];
      } else c.votes[me] = a.ref;
      for (const o of p.options) o.votes = Object.values(c.votes).filter((v) => v === o.ref).length;
      return;
    }
    requireAccess(p.phase === "draft");
    if (a.action === "addPollFilms") {
      const refs = new Set(a.refs);
      requireAccess(
        owner &&
          refs.size === a.refs.length &&
          approved.length + refs.size <= 10 &&
          p.options.length + refs.size <= 60 &&
          !p.options.some((o) => refs.has(o.ref)),
      );
      const films = await Promise.all(a.refs.map((ref) => film(ctx, ref)));
      p.options.push(...films.map((f) => ({ ...f, by: me, votes: 0, approved: true })));
    } else if (a.action === "suggest") {
      requireAccess(
        (owner || p.mode !== "closed") &&
          approved.length < 10 &&
          p.options.length < 60 &&
          !p.options.some((o) => o.ref === a.ref || (!owner && p.mode === "open" && o.by === me)),
      );
      p.options.push({
        ...(await film(ctx, a.ref)),
        by: me,
        votes: 0,
        approved: owner || p.mode !== "approval",
      });
    } else if (a.action === "startVote") {
      requireAccess(owner && approved.length >= 2 && approved.length <= 10);
      p.options = approved;
      p.phase = "voting";
      const started = Date.now();
      p.end = new Date(started + a.duration * 60000).toISOString();
      // Commit the event and the draft-to-voting transition together.
      c.changed = new Date(started).toISOString();
      c.messages.push({
        id: crypto.randomUUID(),
        seq: ++c.seq,
        by: me,
        created: c.changed,
        pollStart: pollCard(p),
        body: "Film oylaması başladı",
        reply: null,
        film: null,
        photo: false,
        reactions: {},
      });
    } else {
      const o = p.options.find((o) => o.ref === a.ref);
      requireAccess(o);
      if (a.action === "approveOption") {
        requireAccess(owner && approved.length < 10);
        o.approved = true;
      } else {
        requireAccess(owner);
        p.options = p.options.filter((v) => v !== o);
      }
    }
  }
}

export async function mutateChat(ctx: Context, a: ChatAction): Promise<string> {
  requireAccess(await ready(true));
  for (let attempt = 0; ; attempt++) {
    try {
      return await updateChat(ctx, a);
    } catch (error) {
      if (!(error instanceof RevisionConflict) || attempt >= 2) throw error;
    }
  }
}
async function updateChat(ctx: Context, a: ChatAction) {
  const me = ctx.userId;
  if (a.action === "block") {
    requireAccess(me !== a.user);
    await setBlock(ctx, a.user, a.enabled);
    await wake([me, a.user], "block");
    return "";
  }
  if (a.action === "preference") {
    const doc = await settings(me);
    const prefs = doc.value ?? { ...defaults };
    prefs[a.key] = a.enabled;
    await doc.commit(prefs);
    return "";
  }
  if (a.action === "createRoom") return create(ctx, a);
  const { c, commit } = await authorized(ctx, a.room);
  const p = c.people[me]!,
    status = state(c, me);
  const target =
    "through" in a
      ? a.through
      : "message" in a
        ? a.message
        : a.action === "message"
          ? a.reply
          : null;
  const pollId =
    a.action === "deletePoll"
      ? a.poll
      : ["poll", "editPoll", "leave", "removeMember"].includes(a.action)
        ? c.poll?.id
        : null;
  if (target) await locate(c, (m) => m.id === target);
  else if (pollId) await locate(c, (m) => m.pollStart?.id === pollId);
  if (a.action === "deleteGroup") {
    requireAccess(c.group && c.admin === me && status === "active");
    await expand(c, c.archive ?? []);
    const members = Object.keys(c.people);
    const paths = [
      ...members.map((uid) => index(uid, c.id)),
      ...c.messages.filter((m) => m.photo).map((m) => asset(c.id, m.id)),
    ];
    // Commit a tombstone first so stale writers and pending invitations cannot reopen it.
    delete c.groupPhoto;
    await commit({
      ...c,
      declined: true,
      people: {},
      messages: [],
      votes: {},
      poll: null,
      films: [],
      name: "",
    });
    for (let start = 0; start < paths.length; start += 12)
      await Promise.allSettled(paths.slice(start, start + 12).map((path) => remove(path)));
    await wake(members, "chat");
    return c.id;
  }
  let upload = "",
    erase = "";
  if (a.action === "answerRoom") {
    requireAccess(status === "request" && (c.group || c.sent));
    if (a.accept) {
      if (c.group) {
        requireAccess(
          Object.values(c.people).filter((person) => person.joined !== null).length < 10,
        );
        await pair(me, c.admin);
      }
      p.joined = c.group ? c.seq : 0;
    } else if (c.group) delete c.people[me];
    else {
      c.declined = true;
      c.messages = [];
    }
  } else if (a.action === "roomOption") {
    if (a.key !== "pinned") requireAccess(!c.group && status === "active");
    p[a.key] = a.enabled;
  } else if (a.action === "clearRoom") {
    requireAccess(status === "active");
    const last = c.messages.find((m) => m.id === a.through);
    requireAccess(last && visible(c, me, last));
    p.cleared = last.seq;
  } else if (a.action === "muteRoom") p.muted = a.muted;
  else if (a.action === "delivered") {
    requireAccess(
      status === "active" && !p.restricted && (c.group || !c.people[other(c, me)]?.restricted),
    );
    const entry = c.messages.find((m) => m.id === a.through);
    requireAccess(entry && entry.by !== me && visible(c, me, entry));
    if (entry.seq <= Math.max(p.delivered ?? 0, p.read)) return c.id;
    p.delivered = entry.seq;
  } else if (a.action === "readRoom") {
    requireAccess(status !== "request");
    const entry = c.messages.find((m) => m.id === a.through);
    if (!entry || entry.seq <= p.read) return c.id;
    if (!visible(c, me, entry)) throw Error("Message unavailable");
    p.receipt = p.hideSeen || p.restricted ? (p.receipt ?? p.read) : entry.seq;
    if (!p.restricted) p.delivered = Math.max(p.delivered ?? 0, entry.seq);
    p.read = entry.seq;
  } else if (a.action === "message") {
    requireAccess(
      status === "active" ||
        (status === "waiting" &&
          !a.target &&
          !c.sent &&
          !!a.body &&
          !a.film &&
          !a.photo &&
          !a.reply),
    );
    requireAccess(
      (a.body || a.film || a.photo || a.target) &&
        (!a.reply || c.messages.some((m) => m.id === a.reply && visible(c, me, m))),
    );
    if (status === "waiting") requireAccess((await settings(other(c, me))).value?.requests ?? true);
    const id = crypto.randomUUID();
    if (a.target) requireAccess(!a.film && !a.photo && !p.restricted);
    const shared = a.target
      ? await (await import("./shared-post.server")).reference(ctx, a.target)
      : null;
    const filmInfo = a.film ? await film(ctx, a.film) : null;
    if (a.photo) {
      upload = asset(c.id, id);
      await put(upload, a.photo);
    }
    c.sent = true;
    c.messages.push({
      ...(shared ? { reference: shared } : {}),
      id,
      seq: ++c.seq,
      by: me,
      body: a.body,
      reply: a.reply ?? null,
      created: new Date().toISOString(),
      film: filmInfo,
      photo: !!upload,
      reactions: {},
    });
    c.changed = new Date().toISOString();
  } else if (a.action === "deleteMessage" || a.action === "react") {
    const msg = c.messages.find((m) => m.id === a.message);
    requireAccess(msg && !msg.pollStart && !msg.watchlistAdded && visible(c, me, msg));
    if (a.action === "deleteMessage") {
      requireAccess(msg.by === me);
      if (msg.photo) erase = asset(c.id, msg.id);
      c.messages = c.messages.filter((m) => m !== msg);
      if (status === "waiting") c.declined = true;
    } else {
      requireAccess(status === "active");
      if (msg.reactions[me] === a.emoji) delete msg.reactions[me];
      else msg.reactions[me] = a.emoji;
    }
  } else await groupChange(ctx, c, a);
  try {
    await commit(c);
  } catch (error) {
    if (upload) await remove(upload).catch(() => undefined);
    throw error;
  }
  if (a.action === "message" || a.action === "groupFilm" || a.action === "startVote") {
    await Promise.allSettled(Object.keys(c.people).map((uid) => put(index(uid, c.id), {}, true)));
  }
  if (
    a.action === "roomOption" ||
    a.action === "clearRoom" ||
    a.action === "muteRoom" ||
    (a.action === "readRoom" && (p.hideSeen || p.restricted))
  )
    await wake([me], "chat");
  else
    await wake(
      [...Object.keys(c.people), ...(a.action === "removeMember" ? [a.user] : [])],
      "chat",
    );
  if (erase) await remove(erase).catch(() => undefined);
  return c.id;
}
export async function reportableMessage(ctx: Context, room: string, id: string) {
  const { c } = await authorized(ctx, room);
  await locate(c, (m) => m.id === id);
  const message = c.messages.find((m) => m.id === id);
  requireAccess(message && message.by !== ctx.userId && visible(c, ctx.userId, message));
  return message.by;
}

export async function callRecipient(ctx: Context, room: string) {
  requireAccess(await ready());
  const { c } = await authorized(ctx, room);
  requireAccess(!c.group && state(c, ctx.userId) === "active");
  const recipient = other(c, ctx.userId);
  requireAccess(!c.people[ctx.userId]?.restricted && !c.people[recipient]?.restricted);
  return recipient;
}
export async function relayCall(ctx: Context, signal: import("./chat.functions").CallSignal) {
  const recipient = await callRecipient(ctx, signal.room);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const token = await get<string>("wake/" + recipient);
  requireAccess(token);
  const channel = supabaseAdmin.channel("wake-" + token);
  try {
    const { room, id, type, video, sdp } = signal;
    const description = type === "offer" || type === "answer";
    requireAccess(!description || sdp?.startsWith("v=0"));
    const result = await channel.httpSend(
      "call",
      { room, id, type, video, ...(description ? { sdp } : {}) },
      { timeout: 3500 },
    );
    requireAccess(result.success);
  } finally {
    await supabaseAdmin.removeChannel(channel);
  }
}

export async function statusRecipients(ctx: Context, room: string) {
  requireAccess(await ready());
  const { c } = await authorized(ctx, room);
  const me = ctx.userId;
  requireAccess(state(c, me) === "active" && !c.people[me]?.restricted);
  const blocked = c.group ? await excluded(me) : new Set<string>();
  return Object.keys(c.people).filter(
    (id) =>
      id !== me && !blocked.has(id) && c.people[id]?.joined != null && !c.people[id]?.restricted,
  );
}
export async function relayStatus(
  ctx: Context,
  { room, type, target }: import("./chat.functions").ChatStatus,
) {
  const ids = await statusRecipients(ctx, room);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await Promise.allSettled(
    ids
      .filter((id) => type !== "online" || id === target)
      .map(async (id) => {
        const token = await get<string>("wake/" + id);
        if (!token) return;
        const channel = supabaseAdmin.channel("wake-" + token);
        try {
          await channel.httpSend("status", { room, type, from: ctx.userId }, { timeout: 2000 });
        } finally {
          await supabaseAdmin.removeChannel(channel);
        }
      }),
  );
}
export async function shareWarning(
  ctx: Context,
  data: { target: string; rooms: string[]; users: string[] },
) {
  requireAccess(await ready());
  const { reference, mayMiss } = await import("./shared-post.server");
  const ref = await reference(ctx, data.target);
  const me = ctx.userId;
  const recipients = await Promise.all(
    data.rooms.map(async (room) => {
      const { c } = await authorized(ctx, room);
      requireAccess(state(c, me) === "active" && !c.people[me]?.restricted);
      return Object.keys(c.people).filter((id) => id !== me && c.people[id]?.joined !== null);
    }),
  );
  if (data.users.length) {
    const followers = await ctx.supabase
      .from("follows")
      .select("follower_id")
      .eq("following_id", me)
      .eq("status", "accepted")
      .in("follower_id", data.users);
    requireAccess(
      !followers.error &&
        data.users.every((id) => followers.data.some((l) => l.follower_id === id)),
    );
  }
  return mayMiss(ref.author, [...data.users, ...recipients.flat()]);
}

export async function removeReportedMessage(room: string, id: string, author: string) {
  const { value: c, commit } = await roomState(room);
  if (!c || c.id !== room) throw Error("Unavailable");
  await locate(c, (m) => m.id === id);
  const msg = c.messages.find((m) => m.id === id);
  if (msg && msg.by !== author) throw Error("Author mismatch");
  if (msg) {
    c.messages = c.messages.filter((m) => m.id !== id);
    await commit(c);
  }
  await remove(asset(room, id));
  await wake(Object.keys(c.people), "chat");
}
