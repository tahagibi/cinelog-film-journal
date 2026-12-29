import { avatarSource } from "@/lib/avatar-source";
import { useState } from "react";
import { cn } from "@/lib/utils";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export function MemberAvatar({
  name,
  src,
  className,
}: {
  name: string;
  src: string | null;
  className?: string;
}) {
  const url = avatarSource(src);
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-[0.7em] font-semibold text-foreground",
        className,
      )}
    >
      {url && broken !== url ? (
        <img
          key={url}
          src={url}
          referrerPolicy="no-referrer"
          onError={() => setBroken(url)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </span>
  );
}
