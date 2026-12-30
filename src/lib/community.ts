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
type Commands = {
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
