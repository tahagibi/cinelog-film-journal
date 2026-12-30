import { ImageSource } from "./image-source";
import { MemberAvatar } from "./member-avatar";
import { centered, coverRatio, coverFrame, avatarFrame, pictureCrop } from "@/lib/cover-crop";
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

function PictureEditor({
  group,
  source,
  initial,
  cover,
  close,
  apply,
}: {
  group: boolean;
  source: ImageBitmap;
  initial: typeof centered;
  cover: boolean;
  close: () => void;
  apply: (value: string, position: typeof centered) => void;
}) {
  const tr = useLang().lang === "tr";
  const frame = cover ? coverFrame : avatarFrame;
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [position, setPosition] = useState(initial);
  const crop = pictureCrop(source, position, frame);
  const draw = useCallback(
    (node: HTMLCanvasElement | null) => {
      canvas.current = node;
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, crop.left, crop.top, crop.width, crop.height);
    },
    [source, frame, crop.left, crop.top, crop.width, crop.height],
  );
  function pan(dx: number, dy: number) {
    setPosition((prev) => pictureCrop(source, { ...prev, x: prev.x + dx, y: prev.y + dy }, frame));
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
          {group
            ? tr
              ? "Grup fotoğrafını ayarla"
              : "Adjust group photo"
            : cover
              ? tr
                ? "Kapak fotoğrafını ayarla"
                : "Adjust cover photo"
              : tr
                ? "Profil fotoğrafını ayarla"
                : "Adjust profile picture"}
        </DialogTitle>
        <DialogDescription>
          {group
            ? tr
              ? "Fotoğrafı sürükleyerek grupta görünecek alanı seç."
              : "Drag to frame your group photo."
            : tr
              ? "Fotoğrafı sürükle veya ok tuşlarıyla taşı. Çerçevede gördüğün alan profilinde görünecek."
              : "Drag the photo or use the arrow keys. The frame shows exactly what appears on your profile."}
        </DialogDescription>
        <canvas
          ref={draw}
          width={frame.width}
          height={frame.height}
          tabIndex={0}
          className={
            "block touch-none cursor-grab bg-card ring-1 ring-border active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-primary " +
            (cover ? "w-full rounded-lg" : "mx-auto w-56 max-w-full rounded-full")
          }
          aria-label={
            cover
              ? tr
                ? "Kapak önizlemesi"
                : "Cover preview"
              : tr
                ? "Profil fotoğrafı önizlemesi"
                : "Profile picture preview"
          }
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
              setPosition(
                pictureCrop(source, { zoom, x: crop.x * ratio, y: crop.y * ratio }, frame),
              );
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
                apply(encode(canvas.current, cover ? 300000 : 20000), position);
              } catch {
                toast.error(
                  tr
                    ? "Fotoğraf hazırlanamadı. Başka bir fotoğraf dene."
                    : "Could not prepare this picture. Try another photo.",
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
  name,
  change,
  group = false,
  cover = false,
}: {
  value: string | null;
  change: (v: string) => void;
  name?: string;
  group?: boolean;
  cover?: boolean;
}) {
  const tr = useLang().lang === "tr";
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{
    source: ImageBitmap;
    blob: Blob;
    initial: typeof centered;
  } | null>(null);
  const previous = useRef<{ value: string; blob: Blob; position: typeof centered } | null>(null);
  useEffect(() => () => editor?.source.close(), [editor]);
  async function editExisting() {
    if (!value) return;
    setBusy(true);
    try {
      const cached = previous.current?.value === value ? previous.current : null;
      let blob = cached?.blob;
      if (!blob) {
        const response = await fetch(value, { credentials: "omit" });
        if (!response.ok) throw Error();
        blob = await response.blob();
      }
      setEditor({
        source: await createImageBitmap(blob),
        blob,
        initial: cached?.position ?? centered,
      });
    } catch {
      toast.error(
        tr
          ? "Fotoğraf açılamadı. Dosyayı cihazından tekrar seç."
          : "Could not open this picture. Choose the file from your device.",
      );
    } finally {
      setBusy(false);
    }
  }
  const title = group
    ? tr
      ? "Grup fotoğrafı"
      : "Group photo"
    : cover
      ? tr
        ? "Kapak fotoğrafı"
        : "Cover photo"
      : tr
        ? "Profil fotoğrafı"
        : "Profile picture";
  return (
    <section className="space-y-2">
      {editor && (
        <PictureEditor
          group={group}
          source={editor.source}
          initial={editor.initial}
          cover={cover}
          close={() => setEditor(null)}
          apply={(url, position) => {
            previous.current = { value: url, blob: editor.blob, position };
            change(url);
            setEditor(null);
          }}
        />
      )}
      {value && !cover && (
        <MemberAvatar name={name || title} src={value} className="size-20 text-lg" />
      )}
      {value && cover && (
        <img
          alt={title}
          src={value}
          style={{ aspectRatio: coverRatio }}
          className="w-full rounded-lg object-cover"
        />
      )}
      <ImageSource
        disabled={busy}
        label={title}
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
            setEditor({ source: bitmap, blob: file, initial: centered });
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
      {value && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} type="button" size="sm" variant="outline" onClick={editExisting}>
            {tr ? "Düzenle" : "Edit"}
          </Button>
          <Button
            disabled={busy}
            size="sm"
            variant="outline"
            type="button"
            onClick={() => {
              previous.current = null;
              change("");
            }}
          >
            {tr ? "Fotoğrafı kaldır" : "Remove picture"}
          </Button>
        </div>
      )}
    </section>
  );
}
