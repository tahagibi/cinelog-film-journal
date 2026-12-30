import { OfficialMark } from "./official";
import { useDirectory } from "@/hooks/use-directory";
import { useMe } from "@/hooks/use-me";

import { useLang } from "@/lib/i18n";

export function Mentions({
  body,
  change,
  max,
}: {
  body: string;
  change: (v: string) => void;
  max: number;
}) {
  const { userId } = useMe();
  const tr = useLang().lang === "tr";
  const typed = body.match(/(?:^|\s)@([\p{L}\p{N}_]{0,24})$/u)?.[1];
  const { results } = useDirectory(userId, typed ?? "", typed !== undefined);
  if (typed === undefined || !results.length) return null;
  return (
    <div
      className="space-y-1 rounded-lg border bg-card p-2"
      aria-label={tr ? "Kişi etiketle" : "Mention a member"}
    >
      {results.slice(0, 5).map((person) => {
        const next = body.slice(0, body.length - typed.length) + person.username + " ";
        return (
          <button
            type="button"
            className="block w-full truncate rounded p-2 text-left text-sm hover:bg-muted"
            key={person.user_id}
            disabled={next.length > max}
            onClick={(e) => {
              const el = e.currentTarget.closest("form,section")?.querySelector("textarea");
              change(next);
              requestAnimationFrame(() => {
                el?.focus();
                el?.setSelectionRange(next.length, next.length);
              });
            }}
          >
            {person.display_name} <OfficialMark id={person.user_id} /> · @{person.username}
          </button>
        );
      })}
    </div>
  );
}
