import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { tr as turkish, enGB } from "react-day-picker/locale";
import { useLang } from "@/lib/i18n";
import { localDate, dateKey, displayDate } from "@/lib/display-date";
import { Calendar } from "./ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Button } from "./ui/button";
export function DatePicker({
  label,
  value,
  onChange,
  min,
  max,
  disabled = false,
  clearable = false,
}: {
  label: string;
  value: string;
  onChange: (day: string) => void;
  min?: string;
  max?: string | undefined;
  disabled?: boolean;
  clearable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const tr = useLang().lang === "tr",
    today = dateKey(new Date()),
    end = max || today;
  const selected = value ? localDate(value) : undefined;
  const within = (d: string) => d <= end && (!min || d >= min);
  function choose(d: string) {
    if (disabled || (!d ? !clearable : !within(d))) return;
    onChange(d);
    setOpen(false);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          disabled={disabled}
          variant="outline"
          aria-label={label + (value ? " · " + displayDate(value, tr, "full") : "")}
          className="h-10 max-w-full gap-2 rounded-xl bg-card px-3 text-sm font-medium hover:border-primary/60 data-[state=open]:border-primary"
        >
          <CalendarDays className="size-4 text-primary" />
          {value ? displayDate(value, tr, "full") : label}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={10}
        className="max-h-[var(--radix-popover-content-available-height)] w-fit max-w-[calc(100vw-20px)] overflow-y-auto rounded-2xl bg-card p-0 shadow-xl"
      >
        <Calendar
          mode="single"
          weekStartsOn={1}
          locale={tr ? turkish : enGB}
          captionLayout="dropdown"
          startMonth={localDate(min || "1888-01-01")}
          endMonth={localDate(end)}
          defaultMonth={selected ?? localDate(end)}
          selected={selected}
          disabled={(d) => !within(dateKey(d))}
          onSelect={(d) => {
            if (d) choose(dateKey(d));
            else setOpen(false);
          }}
          formatters={{
            formatMonthDropdown: (d) =>
              d.toLocaleDateString(tr ? "tr-TR" : "en-GB", { month: "short" }),
          }}
          className="bg-card [--cell-size:clamp(2rem,10vw,2.5rem)] [&_select]:cursor-pointer [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-30"
        />
        <div className="flex items-center justify-between gap-3 border-t px-3 py-2">
          {clearable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!value}
              onClick={() => choose("")}
            >
              {tr ? "Temizle" : "Clear"}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">{label}</span>
          )}
          <Button
            type="button"
            size="sm"
            className="rounded-full"
            disabled={!within(today)}
            onClick={() => choose(today)}
          >
            {tr ? "Bugün" : "Today"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
