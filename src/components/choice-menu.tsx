import { useTapMenu } from "@/hooks/use-tap-menu";
import { Children, isValidElement, type ReactNode, type ComponentProps } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Drama, Star } from "lucide-react";
import { cn } from "@/lib/utils";

type ChoiceProps = {
  "aria-label": string;
  value: string | number;
  disabled?: boolean | undefined;
  className?: string;
  icon?: "genre" | "rating";
  onValueChange: (value: string) => void;
  children: ReactNode;
};

export function ChoiceMenu({
  value,
  disabled,
  children,
  className,
  onValueChange,
  icon,
  "aria-label": label,
}: ChoiceProps) {
  const tap = useTapMenu();
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<ComponentProps<"option">>(child) || child.type !== "option") return [];
    const text = Children.toArray(child.props.children).join("").trim();
    return [{ value: String(child.props.value ?? text), text, disabled: child.props.disabled }];
  });
  const current = String(value);
  const selected = options.find((o) => o.value === current);
  const Icon = icon === "genre" ? Drama : icon === "rating" ? Star : null;
  return (
    <Menu.Root {...tap.root}>
      <Menu.Trigger
        {...tap.trigger}
        type="button"
        aria-label={label}
        disabled={disabled || !options.length}
        className={cn(
          "group inline-flex h-10 min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-primary data-[state=open]:bg-primary/10",
          className,
        )}
      >
        {Icon && (
          <Icon
            aria-hidden
            className={cn(
              "size-4 shrink-0",
              icon === "rating" ? "fill-gold text-gold" : "text-muted-foreground",
            )}
          />
        )}
        <span className="truncate">{(selected?.text ?? label).replace(/^★\s*/, "")}</span>
        <ChevronDown
          aria-hidden
          className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
        />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          collisionPadding={10}
          aria-label={label}
          className="z-[150] min-w-[min(100vw-20px,max(11rem,var(--radix-dropdown-menu-trigger-width)))] max-w-[calc(100vw-20px)] max-h-[min(19rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-1.5 text-foreground shadow-xl [scrollbar-width:thin] [scrollbar-color:var(--muted-foreground)_transparent] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
        >
          <Menu.RadioGroup value={current} onValueChange={onValueChange}>
            {options.map((o) => (
              <Menu.RadioItem
                key={o.value}
                value={o.value}
                disabled={!!o.disabled}
                textValue={o.text.replace(/^★\s*/, "")}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent data-[state=checked]:bg-primary/15 data-[state=checked]:font-semibold"
              >
                {icon === "rating" && o.value !== "0" && (
                  <Star aria-hidden className="size-3.5 shrink-0 fill-gold text-gold" />
                )}
                <span className="flex-1 [overflow-wrap:anywhere]">
                  {o.text.replace(/^★\s*/, "")}
                </span>
                <span className="size-4 shrink-0">
                  <Menu.ItemIndicator>
                    <Check className="size-4 text-destructive" strokeWidth={3} />
                  </Menu.ItemIndicator>
                </span>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
