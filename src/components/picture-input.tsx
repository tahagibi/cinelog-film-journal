import { centered, frame, coverCrop } from "@/lib/cover-crop";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";

// Re-encode the cropped bitmap only. No source metadata leaves the browser.
function encode(canvas: HTMLCanvasElement, limit: number) {
  for (const quality of [0.86, 0.72, 0.55, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length < limit) return url;
  }
  throw Error();
}

function avatar(source: ImageBitmap) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const size = Math.min(source.width, source.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.drawImage(
    source,
    (source.width - size) / 2,
    (source.height - size) / 2,
    size,
    size,
    0,
    0,
    160,
    160,
  );
  return encode(canvas, 20000);
}

function CoverEditor({
  source,
  close,
  apply,
}: {
  source: ImageBitmap;
  close: () => void;
  apply: (value: string) => void;
}) {
  const tr = useLang().lang === "tr";
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [position, setPosition] = useState(centered);
  const crop = coverCrop(source, position);
  const draw = useCallback(
    (node: HTMLCanvasElement | null) => {
      canvas.current = node;
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, crop.left, crop.top, crop.width, crop.height);
    },
    [source, crop.left, crop.top, crop.width, crop.height],
  );
  function pan(dx: number, dy: number) {
    setPosition((prev) => coverCrop(source, { ...prev, x: prev.x + dx, y: prev.y + dy }));
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[95dvh] w-[95vw] max-w-3xl overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogTitle className="pr-6">
          {tr ? "Kapak fotoğrafını ayarla" : "Adjust cover photo"}
        </DialogTitle>
        <DialogDescription>
          {tr
            ? "Fotoğrafı sürükle veya ok tuşlarıyla taşı. Çerçevede gördüğün alan profilinde görünecek."
            : "Drag the photo or use the arrow keys. The frame shows exactly what appears on your profile."}
        </DialogDescription>
        <canvas
          ref={draw}
          width={frame.width}
          height={frame.height}
          tabIndex={0}
          className="block w-full touch-none cursor-grab rounded-lg bg-card ring-1 ring-border active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={tr ? "Kapak önizlemesi" : "Cover preview"}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const last = drag.current;
            if (!last || last.id !== e.pointerId) return;
            const scale = frame.width / e.currentTarget.getBoundingClientRect().width;
            pan((e.clientX - last.x) * scale, (e.clientY - last.y) * scale);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 40 : 8;
            switch (e.key) {
              case "ArrowLeft":
                pan(-step, 0);
                break;
              case "ArrowRight":
                pan(step, 0);
                break;
              case "ArrowUp":
                pan(0, -step);
                break;
              case "ArrowDown":
                pan(0, step);
                break;
              default:
                return;
            }
            e.preventDefault();
          }}
        />
        <label className="flex items-center gap-3 text-sm">
          {tr ? "Yakınlaştır" : "Zoom"}
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={crop.zoom}
            className="min-w-0 flex-1 accent-primary"
            onChange={(e) => {
              const zoom = e.currentTarget.valueAsNumber;
              const ratio = zoom / crop.zoom;
              setPosition(coverCrop(source, { zoom, x: crop.x * ratio, y: crop.y * ratio }));
            }}
          />
          <span className="tabular-nums">{Math.round(crop.zoom * 100)}%</span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            onClick={() => setPosition(centered)}
          >
            {tr ? "Sıfırla" : "Reset"}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            {tr ? "İptal" : "Cancel"}
          </Button>
          <Button
            type="button"
            onClick={() => {
              try {
                if (!canvas.current?.getContext("2d")) throw Error();
                apply(encode(canvas.current, 300000));
              } catch {
                toast.error(
                  tr
                    ? "Kapak hazırlanamadı. Başka bir fotoğraf dene."
                    : "Could not prepare this cover. Try another photo.",
                );
              }
            }}
          >
            {tr ? "Uygula" : "Apply"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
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
  const [source, setSource] = useState<ImageBitmap | null>(null);
  useEffect(() => () => source?.close(), [source]);
  const title = cover
    ? tr
      ? "Kapak fotoğrafı · bu tarayıcı"
      : "Cover · this browser"
    : tr
      ? "Profil fotoğrafı"
      : "Profile picture";
  return (
    <section className="space-y-2">
      {source && (
        <CoverEditor
          source={source}
          close={() => setSource(null)}
          apply={(url) => {
            change(url);
            setSource(null);
          }}
        />
      )}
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
              if (
                !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
                file.size > 8 * 1024 * 1024
              )
                throw Error();
              const bitmap = await createImageBitmap(file);
              if (cover) setSource(bitmap);
              else {
                try {
                  change(avatar(bitmap));
                } finally {
                  bitmap.close();
                }
              }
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
