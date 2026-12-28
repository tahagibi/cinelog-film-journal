import { EyeOff } from "lucide-react";
import { useLang } from "@/lib/i18n";

export function SpoilerToggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const { t } = useLang();
  return (
    <label
      className="inline-flex w-fit max-w-full cursor-pointer items-center rounded-full has-disabled:cursor-not-allowed has-disabled:opacity-50"
      title={t("Contains spoilers")}
    >
      <input
        type="checkbox"
        role="switch"
        aria-label={t("Contains spoilers")}
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="inline-flex min-h-9 select-none items-center gap-1.5 rounded-full border border-border bg-background/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors peer-enabled:hover:border-muted-foreground/50 peer-enabled:hover:text-foreground peer-checked:border-primary/60 peer-checked:bg-primary/10 peer-checked:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background motion-reduce:transition-none">
        <EyeOff aria-hidden="true" className="size-3.5" />
        Spoiler
        <span
          aria-hidden="true"
          className={
            "ml-0.5 flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none " +
            (checked ? "bg-primary" : "bg-muted-foreground/40")
          }
        >
          <span
            className={
              "size-3 rounded-full bg-primary-foreground shadow-sm transition-transform motion-reduce:transition-none " +
              (checked ? "translate-x-3" : "translate-x-0")
            }
          />
        </span>
      </span>
    </label>
  );
}
