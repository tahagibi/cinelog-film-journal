import { useRef } from "react";
import { useFilmNames } from "@/hooks/use-film-names";

export function FilmName({
  filmRef,
  title,
  inline = false,
  heading = false,
}: {
  filmRef: string | undefined;
  title: string;
  inline?: boolean;
  heading?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const names = useFilmNames(filmRef, ref);
  const main = names?.primary || title,
    other = names?.secondary;
  return (
    <span ref={ref} className="min-w-0" title={other ? main + " · " + other : main}>
      {main}
      {other && (
        <span
          className={
            "font-sans font-normal not-italic text-muted-foreground " +
            (heading
              ? "mt-1 block text-base"
              : inline
                ? " text-xs"
                : "mt-0.5 block truncate text-xs leading-4")
          }
        >
          {inline ? " · " : ""}
          {other}
        </span>
      )}
    </span>
  );
}
