import { createContext } from "react";
export const OFFICIAL = "13c9202c-f14d-41ec-9a27-cc699b2b1182";
export type Target = {
  kind: "review" | "comment" | "post";
  ref: string;
  reply?: string | null | undefined;
};
export type CatalogEntry = Target & {
  author: string;
  username: string | null;
  body: string;
  path: string | null;
  created: string;
  removed: string | null;
  pinned: boolean;
};
export type CatalogMode = "all" | "official" | "bin";
export type ManageTarget = { author: string; target: Target; body: string };
export const ManageContext = createContext<null | ((item: ManageTarget) => void)>(null);
