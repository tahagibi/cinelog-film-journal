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
  const engagement = r.likeCount + 2 * r.commentCount + r.helpfulCount * ((r.helpfulAvg ?? 0) / 5) * 1.5;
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
