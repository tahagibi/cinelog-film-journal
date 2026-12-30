import { useRef, useState, type ChangeEventHandler } from "react";
import { Images, FolderOpen, ImagePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useLang } from "@/lib/i18n";

export function ImageSource({
  onChange,
  multiple = false,
  disabled = false,
  label,
}: {
  onChange: ChangeEventHandler<HTMLInputElement>;
  multiple?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const tr = useLang().lang === "tr";
  const [open, set] = useState(false);
  const gallery = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null);
  const title = label ?? (tr ? "Fotoğraf seç" : "Choose photo");
  return (
    <>
      <input
        hidden
        type="file"
        ref={gallery}
        accept="image/*"
        multiple={multiple}
        onChange={onChange}
        disabled={disabled}
      />
      <input
        hidden
        type="file"
        ref={files}
        accept=".jpg,.jpeg,.png,.webp"
        multiple={multiple}
        onChange={onChange}
        disabled={disabled}
      />
      <Popover open={open} onOpenChange={set}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={title}
            title={title}
            disabled={disabled}
            className={
              "flex shrink-0 items-center gap-2 rounded-full p-2 hover:bg-muted disabled:opacity-50 " +
              (label ? "border px-4 text-sm" : "")
            }
          >
            <ImagePlus size={18} />
            {label}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-48 rounded-2xl bg-card p-1.5">
          {(
            [
              [tr ? "Galeri" : "Gallery", gallery, Images],
              [tr ? "Dosyalar" : "Files", files, FolderOpen],
            ] as const
          ).map(([name, ref, Icon]) => (
            <button
              key={String(name)}
              type="button"
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-muted"
              onClick={() => {
                ref.current?.click();
                set(false);
              }}
            >
              <Icon className="size-4 text-destructive" />
              {name}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </>
  );
}
