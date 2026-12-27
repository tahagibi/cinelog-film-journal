import { useRef, useState, type RefObject } from "react";
import { Smile } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

const emojis = [
  "🎬",
  "🍿",
  "🎥",
  "🎞️",
  "⭐",
  "❤️",
  "👏",
  "🔥",
  "💯",
  "🤯",
  "😂",
  "😍",
  "😭",
  "😱",
  "🤔",
  "🏆",
  "🎭",
  "💔",
  "👀",
  "👍",
];

export function EmojiPicker({
  editor,
  body,
  max,
  change,
  disabled,
}: {
  editor: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  body: string;
  max: number;
  change: (value: string) => void;
  disabled?: boolean;
}) {
  const label = useLang().lang === "tr" ? "Emoji ekle" : "Insert emoji";
  const [range, setRange] = useState<[number, number] | null>(null);
  const caret = useRef<number | null>(null);
  const [start, end] = range ?? [body.length, body.length];
  return (
    <Popover
      modal
      open={!!range}
      onOpenChange={(open) => {
        const field = editor.current;
        setRange(
          open ? [field?.selectionStart ?? body.length, field?.selectionEnd ?? body.length] : null,
        );
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={disabled}
          aria-label={label}
          title={label}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Smile />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        align="start"
        collisionPadding={10}
        className="grid w-60 max-w-[90vw] grid-cols-5 gap-1 p-2"
        onCloseAutoFocus={(e) => {
          const field = editor.current;
          if (caret.current !== null && field) {
            e.preventDefault();
            field.focus({ preventScroll: true });
            field.setSelectionRange(caret.current, caret.current);
          }
          caret.current = null;
        }}
      >
        {emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="h-10 rounded-md text-xl hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            disabled={disabled || body.length - (end - start) + emoji.length > max}
            onClick={() => {
              change(body.slice(0, start) + emoji + body.slice(end));
              caret.current = start + emoji.length;
              setRange(null);
            }}
          >
            {emoji}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
