import type { Room } from "@/lib/social";
import { MemberAvatar } from "./member-avatar";
import { cn } from "@/lib/utils";
import { Users } from "lucide-react";

export function GroupAvatar({
  room,
  className,
}: {
  room: Pick<Room, "name" | "groupPhoto" | "groupFaces">;
  className?: string;
}) {
  const [front, back] = room.groupFaces ?? [];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid size-12 shrink-0 place-items-center rounded-full text-sm",
        className,
      )}
    >
      {room.groupPhoto ? (
        <MemberAvatar
          src={room.groupPhoto}
          name={room.name}
          className="size-full ring-1 ring-border"
        />
      ) : front ? (
        <>
          {back && (
            <MemberAvatar
              src={back.photo}
              name={back.name}
              className="absolute right-0 top-0 size-[68%] ring-1 ring-border"
            />
          )}
          <MemberAvatar
            src={front.photo}
            name={front.name}
            className={
              back
                ? "absolute bottom-0 left-0 size-[68%] bg-secondary ring-2 ring-card"
                : "size-full ring-1 ring-border"
            }
          />
        </>
      ) : (
        <span className="grid size-full place-items-center rounded-full bg-primary/15 text-primary">
          <Users className="size-1/2" />
        </span>
      )}
    </span>
  );
}
