import { Globe2, Lock } from "lucide-react";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { publicLists } from "@/lib/showcase";
import { Button } from "./ui/button";
import { toast } from "sonner";

export function ListVisibility({ name }: { name: string }) {
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const lists = publicLists(prefs);
  const visible = lists.some((l) => l.name === name);
  const Icon = visible ? Globe2 : Lock;
  const label = visible ? (tr ? "Herkese açık" : "Public") : tr ? "Gizli" : "Private";
  return (
    <Button
      type="button"
      size="sm"
      variant={visible ? "secondary" : "outline"}
      className="cursor-pointer rounded-full gap-2"
      aria-pressed={visible}
      aria-label={name + " · " + label}
      onClick={() => {
        const list = prefs.lists.find((l) => l.name === name);
        if (!list) return;
        if (!visible && (lists.length >= 10 || list.films.length > 200)) {
          toast.error(
            tr
              ? "En fazla 10 liste paylaşabilirsin. Her listede en fazla 200 film olabilir."
              : "Share up to 10 lists with up to 200 films each.",
          );
          return;
        }
        const chosen = lists.filter((l) => l.name !== name).map((l) => "list:" + l.name);
        if (!visible) chosen.push("list:" + name);
        update({ showcase: { key: prefs.showcase?.key ?? crypto.randomUUID(), chosen } });
      }}
    >
      <Icon className="size-3.5" />
      {label}
    </Button>
  );
}
