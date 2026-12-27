import { useState } from "react";
import { toast } from "sonner";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";

// Re-encode the cropped bitmap only. No source metadata leaves the browser.
async function picture(file: File, cover: boolean) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error();
  const source = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = cover ? 1080 : 160;
    canvas.height = cover ? 300 : 160;
    const scale = Math.max(canvas.width / source.width, canvas.height / source.height);
    const w = source.width * scale,
      h = source.height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(source, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    for (const quality of [0.86, 0.72, 0.55, 0.4]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length < (cover ? 300000 : 20000)) return url;
    }
    throw Error();
  } finally {
    source.close();
  }
}
export function PictureInput({
  value,
  change,
  cover = false,
}: {
  value: string | null;
  change: (v: string) => void;
  cover?: boolean;
}) {
  const tr = useLang().lang === "tr";
  const [busy, setBusy] = useState(false);
  const title = cover
    ? tr
      ? "Kapak fotoğrafı · bu tarayıcı"
      : "Cover · this browser"
    : tr
      ? "Profil fotoğrafı"
      : "Profile picture";
  return (
    <section className="space-y-2">
      {value && (
        <img
          alt={title}
          src={value}
          className={
            cover
              ? "aspect-[18/5] w-full rounded-lg object-cover"
              : "size-20 rounded-full object-cover"
          }
        />
      )}
      <label className="block space-y-2">
        <span>{title}</span>
        <input
          type="file"
          disabled={busy}
          className="block w-full min-w-0 text-xs file:mr-2 file:rounded-md file:bg-muted file:p-2 file:text-foreground"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            try {
              change(await picture(file, cover));
            } catch {
              toast.error(
                tr
                  ? "En fazla 8 MB boyutunda JPG, PNG veya WebP seç."
                  : "Choose a JPG, PNG or WebP up to 8 MB.",
              );
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {value && (
        <Button
          disabled={busy}
          size="sm"
          variant="outline"
          type="button"
          onClick={() => change("")}
        >
          {tr ? "Fotoğrafı kaldır" : "Remove picture"}
        </Button>
      )}
    </section>
  );
}
