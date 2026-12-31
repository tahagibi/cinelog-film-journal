import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
export type Section = "accounts" | "reports" | "feedback";
export type Stats = {
  total: number;
  verified: number;
  online: number;
  newDay: number;
  day: number;
  week: number;
  month: number;
  reports: number;
  feedback: number;
  reviews: number;
  comments: number;
  asOf: string;
};
export type Member = {
  badged?: boolean;
  restriction?: Restriction | null;
  id: string;
  email: string | null;
  username: string | null;
  name: string | null;
  created: string;
  login: string | null;
  seen: string | null;
  online: boolean | null;
  private: boolean | null;
  verified: boolean;
};
export type Ticket = {
  removed_at?: string | null;
  id: string;
  created: string;
  changed: string;
  category: string;
  body: string;
  state: string;
  reporter: string | null;
  target: string | null;
  kind: string | null;
  ref: string | null;
  reply: string | null;
  author: string | null;
};
export type Broadcast = { id: string; body: string; posted: string; unread: boolean };
type Commands = {
  cl_broadcast: [{ message_in: string | null; body_in: string }, void];
  cl_read_broadcasts: [{ ids: string[] }, void];
  cl_badge: [{ member_in: string; enabled_in: boolean }, void];
  cl_badge_seen: [{ grant_time: string }, void];
  cl_unpin: [{ post_in: string }, void];
  cl_read_official: [{ through_time: string }, void];
  cl_board: [undefined, Board];
  cl_restrict: [{ member_in: string; days_in: number; reason_in: string }, void];
  cl_notice: [
    {
      op: "publish" | "withdraw" | "dismiss";
      notice_id: string | null;
      title_in: string;
      body_in: string;
    },
    void,
  ];
  cl_is_owner: [undefined, boolean];
  cl_ping: [undefined, void];
  cl_console: [
    { section_in: Section; term: string; filter_in: string; page_in: number },
    { stats: Stats; items: (Member | Ticket)[] },
  ];
  cl_feedback: [{ body_in: string; category_in: string }, void];
  cl_set_state: [{ ticket: string; next_state: string }, void];
};
export async function community<K extends keyof Commands>(name: K, args: Commands[K][0]) {
  const { data, error } = await (supabase as unknown as SupabaseClient).rpc(name, args ?? {});
  if (error) throw new Error(error.message === "Feedback limit" ? "limit" : "unavailable");
  return data as Commands[K][1];
}
export type Restriction = { expires: string | null; reason: string };
export type Notice = {
  id: string;
  title: string;
  body: string;
  created: string;
  dismissed: boolean;
};
export type Board =
  | { blocked: true; frozen?: boolean; restriction: Restriction | null }
  | {
      blocked: false;
      notices: Notice[];
      broadcasts?: Broadcast[];
      badgeIds?: string[];
      badgeNotice?: { posted: string; unread: boolean } | null;
      pinned?: string | null;
      official?: { post: string; preview: string; posted: string; unread: boolean }[];
    };
