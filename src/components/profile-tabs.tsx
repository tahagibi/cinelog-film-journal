import {
  ChartNoAxesColumn,
  Clapperboard,
  Heart,
  LayoutList,
  ListVideo,
  MessagesSquare,
  Repeat2,
  Star,
} from "lucide-react";
import { cn } from "@/lib/utils";

const icons = {
  posts: LayoutList,
  reposts: Repeat2,
  reviews: Star,
  films: Clapperboard,
  replies: MessagesSquare,
  lists: ListVideo,
  stats: ChartNoAxesColumn,
  likes: Heart,
};
export function ProfileTabs({
  tabs,
  tab,
  select,
  tr,
}: {
  tabs: Record<string, string>;
  tab: string;
  select: (value: string) => void;
  tr: boolean;
}) {
  const entries = Object.entries(tabs);
  return (
    <nav aria-label={tr ? "Profil bölümleri" : "Profile sections"} className="@container">
      <div
        className={cn(
          "grid gap-1 rounded-2xl border bg-card/80 p-1 @min-[880px]:flex @min-[880px]:p-1.5",
          entries.length === 5 ? "grid-cols-6 @min-[435px]:grid-cols-5" : "grid-cols-4",
        )}
      >
        {entries.map(([key, label]) => {
          const Icon = icons[key as keyof typeof icons];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => select(key)}
              className={cn(
                "flex min-w-0 cursor-pointer flex-col items-center justify-start @min-[660px]:justify-center gap-1.5 rounded-xl px-0.5 py-2.5 text-center text-[11px] font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring @min-[480px]:text-xs @min-[660px]:flex-row @min-[660px]:gap-2 @min-[880px]:flex-auto @min-[880px]:px-2 @min-[880px]:py-3 @min-[880px]:text-[13px]",
                entries.length === 5 &&
                  "col-span-2 nth-[n+4]:col-span-3 @min-[435px]:col-span-1 @min-[435px]:nth-[n+4]:col-span-1",
                tab === key
                  ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon
                aria-hidden
                className="size-[17px] shrink-0"
                strokeWidth={tab === key ? 2.2 : 1.8}
              />
              <span className="max-w-full [overflow-wrap:anywhere]">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
