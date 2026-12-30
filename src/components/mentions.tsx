import { OfficialMark } from "./official";
import { useQuery } from "@tanstack/react-query";
import { useMe } from "@/hooks/use-me";
import { useSearchTerm } from "@/hooks/use-search-term";
import { searchProfiles } from "@/lib/api";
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
  const typed = body.match(/(?:^|\s)@([\p{L}\p{N}_]{1,24})$/u)?.[1] ?? "";
  const term = useSearchTerm(typed);
  const result = useQuery({
    queryKey: ["mention-options", userId, term],
    enabled: !!userId && !!term && term === typed,
    queryFn: () => searchProfiles(term),
  });
  if (!term || term !== typed || !result.data?.length) return null;
  return (
    <div
      className="space-y-1 rounded-lg border bg-card p-2"
      aria-label={tr ? "Kişi etiketle" : "Mention a member"}
    >
      {result.data.slice(0, 5).map((person) => {
        const next = body.slice(0, -typed.length) + person.username + " ";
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
