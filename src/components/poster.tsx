import { useRef } from "react";
import { useFilmNames } from "@/hooks/use-film-names";
import { cn } from "@/lib/utils";

type PosterProps = {
  filmRef?: string | undefined;
  src: string | null;
  title: string;
  className?: string;
  /** The first posters a visitor sees load eagerly; the rest load as they come near. */
  priority?: boolean;
  glow?: boolean;
};

export function Poster({
  filmRef,
  src,
  title,
  className,
  priority = false,
  glow = true,
}: PosterProps) {
  const ref = useRef<HTMLDivElement>(null);
  const names = useFilmNames(filmRef, ref);
  src = src ?? names?.posterUrl ?? null;
  title = names?.primary ?? title;
  return (
    <div
      ref={ref}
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
