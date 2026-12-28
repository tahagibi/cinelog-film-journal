import type { Post, Member } from "./social";
import type { ReviewItem } from "./types";
export type Entry = {
  target: string;
  created: string;
  actor?: Member;
  review: ReviewItem | null;
  post: Post | null;
};
export function mergeTimeline(
  sources: { rows: Entry[]; more: boolean }[],
  muted: string[],
  hidden: string[],
) {
  // Don't show an older item until all streams have been read through that date.
  const edges = sources.map((s) =>
    s.more ? (s.rows.length ? Date.parse(s.rows.at(-1)!.created) : Infinity) : -Infinity,
  );
  const cutoff = Math.max(...edges);
  const seen = new Set<string>();
  const rows = sources
    .flatMap((s) => s.rows)
    .sort(
      (a, b) => Date.parse(b.created) - Date.parse(a.created) || a.target.localeCompare(b.target),
    )
    .filter((r) => {
      if (
        Date.parse(r.created) < cutoff ||
        seen.has(r.target) ||
        hidden.includes(r.target) ||
        muted.includes(r.actor?.id ?? "") ||
        muted.includes(r.review?.userId ?? r.post!.author.id)
      )
        return false;
      seen.add(r.target);
      return true;
    });
  return { rows, next: cutoff === -Infinity ? -1 : edges.indexOf(cutoff) };
}
