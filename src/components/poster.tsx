import { cn } from "@/lib/utils";

type PosterProps = {
  src: string | null;
  title: string;
  className?: string;
  /** The first posters a visitor sees load eagerly; the rest load as they come near. */
  priority?: boolean;
  glow?: boolean;
};

export function Poster({ src, title, className, priority = false, glow = true }: PosterProps) {
  return (
    <div
      className={cn(
        "relative aspect-[2/3] overflow-hidden rounded-[10px] bg-secondary",
        glow && "glow",
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt={`Poster of ${title}`}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-2 text-center font-display text-xs italic text-muted-foreground">
          {title}
        </div>
      )}
    </div>
  );
}
