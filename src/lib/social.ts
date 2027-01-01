import { supabase } from "@/integrations/supabase/client";
import type { FilmLite } from "./types";

export type Member = { id: string; username: string; name: string; photo: string | null };
export type Post = {
  id: string;
  author: Member;
  created: string;
  body: string;
  photo: string | null;
  spoiler: boolean;
  review: string | null;
  original: Post | null;
  repost: boolean;
  likes: number;
  liked: boolean;
  replyCount?: number;
  photoCount?: number;
  edited?: boolean;
  quote?: string;
  canReply?: boolean;
  audience?: "everyone" | "following" | "closed";
  poll?: { options: string[]; counts: number[]; choice: number | null };
  moreReplies?: boolean;
  replies: {
    id: string;
    author: Member;
    body: string;
    parent: string | null;
    created?: string;
    spoiler?: boolean;
    liked?: boolean;
    likes?: number;
    edited?: boolean;
  }[];
};
export type SharedPost =
  | { state: "deleted" | "unavailable" }
  | { state: "pending" | "private"; username: string }
  | {
      state: "open";
      authorId?: string;
      target: string;
      name: string;
      username: string;
      avatar: string | null;
      body: string;
      spoiler: boolean;
      photo: boolean;
      filmRef?: string | null;
      title: string | null;
      poster: string | null;
    };
export type Message = {
  watchlistAdded?: boolean;
  pollStart?: { id: string; count: number; films?: (FilmLite & { votes?: number })[] };
  shared?: SharedPost;
  delivered?: boolean;
  seen?: boolean;
  id: string;
  author: Member;
  body: string;
  created: string;
  film: FilmLite | null;
  photo: string | null;
  reply: string | null;
  reactions: string[];
};
export type GroupFilm = FilmLite & { username?: string | null; by: string; watched: boolean };
export type Mode = "closed" | "open" | "approval";
export type Poll = {
  id: string;
  owner: string;
  mode: Mode;
  phase: "draft" | "voting" | "ended";
  end: string | null;
  choice: string | null;
  options: (FilmLite & { by: string; approved: boolean; votes: number })[];
};
export type Room = {
  groupPhoto?: string | undefined;
  groupFaces?: Pick<Member, "name" | "photo">[] | undefined;
  deliveryThrough?: string;
  pinned?: boolean;
  restricted?: boolean;
  quietCalls?: boolean;
  hideSeen?: boolean;
  portraits?: Record<string, string | null>;
  peer?: Member;
  preview?: {
    watchlistAdded?: boolean;
    pollStart?: { id: string; count: number };
    shared?: boolean;
    mine: boolean;
    sender: string;
    body: string;
    photo: boolean;
    filmRef?: string | null;
    film: string | null;
    created: string;
  };
  total?: number;
  before?: number;
  filmRefs?: string[];
  invited?: string[];
  changed?: string;
  id: string;
  name: string;
  group: boolean;
  admin: string;
  members: Member[];
  state: "request" | "waiting" | "active";
  unread: number;
  muted: boolean;
  messages: Message[];
  films: GroupFilm[];
  poll: Poll | null;
};
export const events = [
  "follow",
  "request",
  "accepted",
  "like",
  "comment",
  "reply",
  "repost",
  "quote",
  "mention",
  "helpful",
  "new_review",
] as const;
export type Notification = {
  id: string;
  actor: Member;
  kind: (typeof events)[number];
  read: boolean;
  review: string | null;
  post: string | null;
  created: string;
};
export type Social = {
  rooms: Room[];
  notifications: Notification[];
  settings: {
    blocked: Member[];
    disabled: string[];
    requests: boolean;
    invites: boolean;
    receipts: boolean;
  };
};
export type SocialPostInput = {
  body: string;
  photo: string | null;
  spoiler: boolean;
  original?: string;
  review?: string;
  repost: boolean;
};

// All permissions and identifiers are resolved by the user-scoped Cloud RPC.
// No service-role access or local simulation of another member's account.
export async function community<T>(action: string, payload: object = {}): Promise<T> {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    name: string,
    args: { action: string; payload: object },
  ) => Promise<{ data: T; error: { code: string } | null }>;
  const { data, error } = await rpc("cinelog_social", { action, payload });
  if (error) throw new Error(error.code === "PGRST202" ? "unavailable" : "failed");
  return data;
}
export function pollRules(p: Poll, me: string, now: number) {
  const approved = p.options.filter((o) => o.approved);
  const owner = me === p.owner;
  const ended = p.phase === "ended" || (p.end !== null && Date.parse(p.end) <= now);
  const draft = p.phase === "draft" && !ended;
  const canSuggest =
    draft &&
    (owner || p.mode !== "closed") &&
    (owner || p.mode !== "open" || !p.options.some((o) => o.by === me)) &&
    approved.length < 10;
  return {
    approved,
    ended,
    owner,
    canSuggest,
    canStart: draft && owner && approved.length >= 2 && approved.length <= 10,
    canVote: p.phase === "voting" && !ended,
  };
}

export function votingOpen(p: Poll, now: number) {
  return p.phase === "voting" && !!p.end && Date.parse(p.end) > now;
}
