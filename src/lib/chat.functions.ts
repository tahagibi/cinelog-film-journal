import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "./member-middleware";

const uuid = z.string().uuid();
const room = z.union([uuid, z.string().regex(/^[a-f0-9-]{36}_[a-f0-9-]{36}$/i)]);
const ref = z.union([uuid, z.string().regex(/^tmdb-(?:tv-)?\d{1,10}$/)]);
const target = z.union([uuid, z.string().regex(/^[a-f0-9-]{36}_[a-f0-9-]{36}$/i)]);
const operation = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("createRoom"),
    members: z.array(uuid).min(1).max(9),
    name: z.string().trim().max(60),
    group: z.boolean(),
  }),
  z.object({ action: z.literal("answerRoom"), room, accept: z.boolean() }),
  z.object({ action: z.literal("delivered"), room, through: uuid }),
  z.object({ action: z.literal("readRoom"), room, through: uuid.optional() }),
  z.object({
    action: z.literal("roomOption"),
    room,
    key: z.enum(["pinned", "restricted", "quietCalls", "hideSeen"]),
    enabled: z.boolean(),
  }),
  z.object({ action: z.literal("clearRoom"), room, through: uuid }),
  z.object({ action: z.literal("muteRoom"), room, muted: z.boolean() }),
  z.object({
    action: z.literal("message"),
    target: target.optional(),
    room,
    body: z.string().trim().max(2000).default(""),
    photo: z
      .string()
      .max(1400000)
      .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/)
      .nullish(),
    film: ref.nullish(),
    reply: uuid.nullish(),
  }),
  z.object({ action: z.literal("react"), room, message: uuid, emoji: z.enum(["❤️", "😂", "👍"]) }),
  z.object({ action: z.literal("deleteMessage"), room, message: uuid }),
  z.object({
    action: z.literal("invite"),
    room,
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{3,24}$/),
  }),
  z.object({ action: z.literal("transferAdmin"), room, user: uuid }),
  z.object({ action: z.literal("removeGroupFilm"), room, ref }),
  z.object({ action: z.literal("removeMember"), room, user: uuid }),
  z.object({ action: z.literal("leave"), room }),
  z.object({
    action: z.literal("groupPhoto"),
    room,
    photo: z
      .string()
      .max(20000)
      .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/)
      .nullable(),
  }),
  z.object({ action: z.literal("deleteGroup"), room }),
  z.object({
    action: z.literal("preference"),
    key: z.enum(["requests", "invites"]),
    enabled: z.boolean(),
  }),
  z.object({ action: z.literal("block"), user: uuid, enabled: z.boolean() }),
  z.object({ action: z.literal("groupFilm"), room, ref }),
  z.object({ action: z.literal("watched"), room, ref, watched: z.boolean() }),
  z.object({ action: z.literal("poll"), room, mode: z.enum(["approval", "closed", "open"]) }),
  z.object({
    action: z.literal("addPollFilms"),
    room,
    poll: uuid,
    refs: z.array(ref).min(1).max(10),
  }),
  z.object({ action: z.literal("deletePoll"), room, poll: uuid }),
  z.object({
    action: z.literal("editPoll"),
    room,
    poll: uuid,
    refs: z.array(ref).min(2).max(10),
    duration: z.number().int().min(5).max(1440).optional(),
  }),
  z.object({
    action: z.literal("pollMode"),
    room,
    poll: uuid,
    mode: z.enum(["open", "closed", "approval"]),
  }),
  z.object({ action: z.literal("suggest"), room, poll: uuid, ref }),
  z.object({ action: z.literal("removeOption"), room, poll: uuid, ref }),
  z.object({ action: z.literal("approveOption"), room, poll: uuid, ref }),
  z.object({
    action: z.literal("startVote"),
    room,
    poll: uuid,
    duration: z.number().int().min(5).max(1440),
  }),
  z.object({ action: z.literal("vote"), room, poll: uuid, ref, withdraw: z.boolean().optional() }),
]);
export type ChatAction = z.infer<typeof operation>;
export const changeChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => operation.parse(d))
  .handler(async ({ context, data }) => {
    const { mutateChat } = await import("./chat.server");
    return mutateChat(context, data);
  });
export const inboxChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ offset: z.number().int().nonnegative() }).parse(d))
  .handler(async ({ context, data }) => {
    const { inbox } = await import("./chat.server");
    return inbox(context, data.offset);
  });
export const readChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        room,
        limit: z.number().int().min(1).max(100),
        before: z.number().int().positive().optional(),
        term: z.string().max(160).optional(),
        kind: z.enum(["all", "media", "films", "photos"]).optional(),
        aliases: z.array(ref).max(5000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { thread } = await import("./chat.server");
    return thread(context, data.room, data.limit, data);
  });
export const chatPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ room, message: uuid }).parse(d))
  .handler(async ({ context, data }) => {
    const { photo } = await import("./chat.server");
    return photo(context, data.room, data.message);
  });

const call = z.object({
  room,
  id: uuid,
  video: z.boolean(),
  type: z.enum(["ring", "accept", "offer", "answer", "end"]),
  sdp: z.string().max(32000).optional(),
});
export type CallSignal = z.infer<typeof call>;
export const signalChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => call.parse(d))
  .handler(async () => {
    throw Error("Calling is disabled");
  });

const status = z.object({
  room,
  type: z.enum(["probe", "online", "typing", "idle"]),
  target: uuid.optional(),
});
export type ChatStatus = z.infer<typeof status>;
export const signalStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => status.parse(d))
  .handler(async ({ context, data }) => {
    const { relayStatus } = await import("./chat.server");
    await relayStatus(context, data);
  });
export const checkShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ target, rooms: z.array(room).max(20), users: z.array(uuid).max(20) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { shareWarning } = await import("./chat.server");
    return shareWarning(context, data);
  });

export const countChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { unreadCount } = await import("./chat.server");
    return unreadCount(context);
  });
