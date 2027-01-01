import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "./member-middleware";

const id = z.string().regex(/^[a-f0-9-]{36}_[a-f0-9-]{36}$/i);
const photo = z
  .string()
  .max(1400000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/);
const audience = z.enum(["everyone", "following", "closed"]);
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    body: z.string().trim().max(500),
    photos: z.array(photo).max(4).optional(),
    quote: z.union([id, z.string().uuid()]).optional(),
    audience: audience.optional(),
    poll: z.array(z.string().trim().min(1).max(60)).min(2).max(4).optional(),
    spoiler: z.boolean(),
  }),
  z.object({
    action: z.literal("edit"),
    photos: z
      .array(z.union([photo, z.number().int().min(0).max(3)]))
      .max(4)
      .optional(),
    poll: z.array(z.string().trim().min(1).max(60)).min(2).max(4).nullable().optional(),
    post: id,
    body: z.string().trim().max(500),
    spoiler: z.boolean(),
    audience: audience.optional(),
  }),
  z.object({
    action: z.literal("vote"),
    options: z.array(z.string().max(60)).max(4).optional(),
    post: id,
    choice: z.number().int().min(0).max(3),
  }),
  z.object({
    action: z.literal("editReply"),
    post: id,
    comment: z.string().uuid(),
    body: z.string().trim().min(1).max(2000),
    spoiler: z.boolean(),
  }),
  z.object({ action: z.literal("deleteReply"), post: id, comment: z.string().uuid() }),
  z.object({
    action: z.literal("likeReply"),
    post: id,
    comment: z.string().uuid(),
    liked: z.boolean(),
  }),
  z.object({ action: z.literal("delete"), post: id }),
  z.object({ action: z.literal("like"), post: id, liked: z.boolean() }),
  z.object({
    action: z.literal("reply"),
    post: id,
    body: z.string().trim().min(1).max(2000),
    parent: z.string().uuid().nullable(),
    spoiler: z.boolean().optional(),
  }),
]);
export const writeText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    const { write } = await import("./text-posts.server");
    return (await write(context, data)) ?? true;
  });
export type TextAction = z.infer<typeof input>;
const filters = z.object({
  id: id.optional(),
  author: z.string().uuid().optional(),
  likesOwner: z.string().uuid().optional(),
  personal: z.enum(["likes", "replies"]).optional(),
  media: z.boolean().optional(),
  replyOffset: z.number().int().nonnegative().optional(),
  term: z.string().max(200).optional(),
  stream: z.enum(["circle", "explore"]).optional(),
  offset: z.number().int().nonnegative(),
});
export type TextFilter = z.infer<typeof filters>;
export const readText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => filters.parse(d))
  .handler(async ({ data, context }) => {
    const { read } = await import("./text-posts.server");
    return read(context, data);
  });

export const getTextActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { textActivity, signals } = await import("./text-posts.server");
    return (await Promise.all([textActivity(context), signals(context)])).flat();
  });

export const setRepost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ target: z.union([id, z.string().uuid()]), active: z.boolean() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { toggleRepost } = await import("./text-posts.server");
    await toggleRepost(context, data.target, data.active);
    return data.active;
  });
export const myReposts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ownReposts } = await import("./text-posts.server");
    return ownReposts(context);
  });
export const listReposts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => filters.pick({ author: true, stream: true, offset: true }).parse(d))
  .handler(async ({ context, data }) => {
    const { reposts } = await import("./text-posts.server");
    return reposts(context, data);
  });

export const loadPostPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id }).parse(d))
  .handler(async ({ context, data }) => {
    const { images } = await import("./text-posts.server");
    return images(context, data.id);
  });

const receipt = z.object({
  read: z.array(z.string().max(384)).max(30),
  removed: z.array(z.string().max(384)).max(1),
});
export const notificationState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => receipt.optional().parse(data))
  .handler(async ({ context, data }) => {
    const { receipts } = await import("./text-posts.server");
    return receipts(context, data);
  });

const filmRef = z.string().uuid();
const showcase = z.object({
  autoKey: z.string().uuid().optional(),
  cover: z.union([
    z.literal(""),
    z
      .string()
      .max(310000)
      .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/),
  ]),
  favorites: z.array(filmRef).max(4),
  pins: z.array(z.union([filmRef, z.string().regex(/^post:[a-f0-9-]{36}_[a-f0-9-]{36}$/i)])).max(3),
  lists: z
    .array(z.object({ name: z.string().trim().min(1).max(100), films: z.array(filmRef).max(200) }))
    .max(10),
});
export type Showcase = z.infer<typeof showcase>;
const changes = showcase
  .omit({ autoKey: true })
  .partial()
  .extend({
    initial: z.boolean().optional(),
    remove: z.array(z.string().min(1).max(100)).max(100).optional(),
  });
export type ProfileChanges = z.infer<typeof changes>;
export const refreshShowcase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => changes.parse(d))
  .handler(async ({ context, data }) => {
    const { updateSharedProfile } = await import("./text-posts.server");
    await updateSharedProfile(context, data);
    return true;
  });
export const getShowcase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => filmRef.parse(d))
  .handler(async ({ context, data }) => {
    const { readShowcase } = await import("./text-posts.server");
    return readShowcase(context, data);
  });

export const accountBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("read") }),
        z.object({ action: z.literal("remove") }),
        z.object({ action: z.literal("write"), value: z.string().max(1500000) }),
      ])
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { privateBackup } = await import("./text-posts.server");
    return privateBackup(
      context,
      data.action === "write" ? data.value : data.action === "remove" ? null : undefined,
    );
  });

const likesMode = z.enum(["private", "followers", "public"]);
export type LikesMode = z.infer<typeof likesMode>;
export const likesAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ owner: z.string().uuid(), mode: likesMode.optional() }).parse(d))
  .handler(async ({ context, data }) => {
    const { likeAudience } = await import("./text-posts.server");
    return likeAudience(context, data.owner, data.mode);
  });
export const likedReviews = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ owner: z.string().uuid(), page: z.number().int().nonnegative() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { sharedReviews } = await import("./text-posts.server");
    return sharedReviews(context, data.owner, data.page);
  });

export const getPostLikers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        target: z.union([id, z.string().uuid()]),
        offset: z.number().int().min(0).max(1000000),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { postLikers } = await import("./text-posts.server");
    return postLikers(context, data.target, data.offset);
  });
export const getReviewLikeEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { incomingReviewLikes } = await import("./text-posts.server");
    return incomingReviewLikes(context);
  });

export const getShowcaseHeader = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => filmRef.parse(d))
  .handler(async ({ context, data }) => {
    const { readShowcaseHeader } = await import("./text-posts.server");
    return readShowcaseHeader(context, data);
  });

// Read bodies only when a notification page is open. The permanent archive keeps references.
export const inboxComments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw) =>
    z
      .array(z.object({ post: id, action: id }))
      .max(30)
      .parse(raw),
  )
  .handler(async ({ context, data }) => {
    const { notificationComments } = await import("./text-posts.server");
    return notificationComments(context, data);
  });

export const discoverLists = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z.object({ term: z.string().trim().max(200), offset: z.number().int().nonnegative() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { publicShelves } = await import("./text-posts.server");
    return publicShelves(context, data.term, data.offset);
  });

export const previousVersions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.union([id, z.string().uuid()]).parse(input))
  .handler(async ({ data, context }) =>
    (await import("./text-posts.server")).versions(context, data),
  );
