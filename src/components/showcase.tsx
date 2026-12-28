import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { saveShowcase, type Showcase } from "@/lib/text-posts.functions";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { showcaseData } from "@/lib/showcase";
export function ShowcaseSettings() {
  const { prefs, update } = useLibrary();
  const tr = useLang().lang === "tr";
  const [draft, setChosen] = useState<string[]>();
  const chosen = draft ?? prefs.showcase?.chosen ?? [];
  const save = useServerFn(saveShowcase);
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: Showcase | null) => save({ data }),
    onSuccess: (_, data) => {
      update({ showcase: data?.autoKey ? { key: data.autoKey, chosen } : null });
      setChosen(undefined);
      void qc.invalidateQueries({ queryKey: ["profile", "showcase"] });
      toast.success(tr ? "Profil vitrini güncellendi" : "Profile showcase updated");
    },
    onError: () =>
      toast.error(
        tr
          ? "Vitrin kaydedilemedi. Sabitleri ve depolama izinlerini kontrol et."
          : "Couldn't save showcase. Check pins and storage permissions.",
      ),
  });
  const options = [
    ["cover", tr ? "Kaydedilmiş kapak" : "Saved cover", !!prefs.cover],
    ["favorites", tr ? "Favori filmler" : "Favourite films", !!prefs.favorites.length],
    ["pins", tr ? "Sabit gönderiler" : "Pinned posts", !!prefs.pins.length],
    ...prefs.lists.map(
      (l) =>
        [
          "list:" + l.name,
          l.name + " · " + l.films.length,
          l.films.length > 0 && l.films.length <= 200,
        ] as const,
    ),
  ] as const;
  return (
    <fieldset
      disabled={mutation.isPending}
      className="mt-4 space-y-3 border bg-card p-5 rounded-xl text-sm"
    >
      <h3 className="font-display text-xl">{tr ? "Profil vitrini" : "Profile showcase"}</h3>
      <p className="text-muted-foreground">
        {tr
          ? "Yalnızca seçtiğin bölümler profilinde görünür ve değiştikçe otomatik güncellenir. Gizli hesapta sadece onaylı takipçilerin görür. Her paylaşım önceki vitrinin yerini alır. En fazla 10 liste ve liste başına 200 film seçebilirsin."
          : "Selected sections automatically update on your profile. Only approved followers see it on private profiles. Each update replaces the previous showcase. Select up to 10 lists of 200 films each."}
      </p>
      {options.map(([key, label, enabled]) => (
        <label key={key} className="block break-words">
          <input
            type="checkbox"
            disabled={!enabled && !chosen.includes(key)}
            checked={chosen.includes(key)}
            onChange={(e) =>
              setChosen(e.target.checked ? [...chosen, key] : chosen.filter((v) => v !== key))
            }
          />{" "}
          {label}
        </label>
      ))}
      <div className="flex gap-2 flex-wrap">
        <Button
          disabled={!chosen.length || chosen.filter((s) => s.startsWith("list:")).length > 10}
          onClick={() => {
            if (
              confirm(
                tr
                  ? "Seçilen bölümler profilinde paylaşılsın ve otomatik güncellensin mi?"
                  : "Publish these sections and keep them updated automatically?",
              )
            )
              mutation.mutate(showcaseData(prefs, chosen, crypto.randomUUID()));
          }}
        >
          {tr ? "Profilimde paylaş" : "Publish on profile"}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            if (
              confirm(
                tr
                  ? "Paylaşılan vitrin kaldırılsın mı? Bu cihazdaki veriler korunur."
                  : "Remove shared showcase? Local data will stay.",
              )
            )
              mutation.mutate(null);
          }}
        >
          {tr ? "Vitrini kaldır" : "Remove showcase"}
        </Button>
      </div>
    </fieldset>
  );
}
