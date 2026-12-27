// Trending reviews: engagement (likes, comments, helpful ratings) that fades with age.

export type TrendInput = {
  createdAt: string;
  likeCount: number;
  commentCount: number;
  helpfulCount: number;
  helpfulAvg: number | null;
};

export const TRENDING_WINDOW_DAYS = 14;

export function trendingScore(r: TrendInput, now: Date): number {
  const ageHours = Math.max(0, (now.getTime() - new Date(r.createdAt).getTime()) / 36e5);
  const engagement =
    r.likeCount + 2 * r.commentCount + r.helpfulCount * ((r.helpfulAvg ?? 0) / 5) * 1.5;
  return engagement / Math.pow(ageHours + 12, 1.2);
}

/** Reviews with no engagement at all never trend. */
export function rankTrending<T extends TrendInput>(reviews: T[], now: Date, limit: number): T[] {
  return reviews
    .map((r) => ({ r, s: trendingScore(r, now) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.r);
}
export function weeklyGrowth(
  entries: { film_id: string; created_at: string; films: { title: string } }[],
  now: number,
) {
  const map = new Map<string, { id: string; title: string; delta: number }>();
  for (const r of entries) {
    const age = now - Date.parse(r.created_at);
    if (!(age >= 0 && age < 14 * 86400000)) continue;
    const item = map.get(r.film_id) ?? { id: r.film_id, title: r.films.title, delta: 0 };
    item.delta += age < 7 * 86400000 ? 1 : -1;
    map.set(item.id, item);
  }
  return [...map.values()]
    .filter((f) => f.delta > 0)
    .sort((a, b) => b.delta - a.delta || a.title.localeCompare(b.title))
    .slice(0, 5);
}
