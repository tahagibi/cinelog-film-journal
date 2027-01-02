import { datesFor } from "@/lib/viewing-dates";
import { ResumeDetails } from "@/components/resume-details";
import { useEntryState } from "@/hooks/use-entry-state";
import { displayDate } from "@/lib/display-date";
import { DatePicker } from "@/components/date-picker";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { Poster } from "./poster";
import { cn } from "@/lib/utils";
import { FilmName } from "@/components/film-name";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Target,
  Pencil,
  Plus,
  Minus,
  Check,
} from "lucide-react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useLibrary } from "@/hooks/use-library";
import { useLang } from "@/lib/i18n";
import { monthGrid, wrapped, viewings } from "@/lib/journal";
import type { VaultEntry } from "@/lib/api";
import { Button } from "./ui/button";

export function Rewatch({ id, first }: { id: string; first: string }) {
  const { prefs, update } = useLibrary(),
    tr = useLang().lang === "tr";
  const today = new Date().toLocaleDateString("sv");
  const [date, setDate] = useState(today);
  const dates = datesFor(first, prefs.rewatches[id]);
  const save = (next: string[]) => update({ rewatches: { ...prefs.rewatches, [id]: next } });
  return (
    <ResumeDetails resumeId={"log-date." + id} className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {tr ? "Tekrar izledim" : "Log a rewatch"} · {dates.length + 1} {tr ? "izleme" : "viewings"}
      </summary>
      <p className="my-2 text-muted-foreground">
        {tr ? "İlk izleme" : "First watch"} · {displayDate(first, tr, "full")} ·{" "}
        {tr ? "Ek tarihler bu tarayıcıda saklanır." : "Extra dates are saved in this browser."}
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (date && date >= first && date <= today) save([...dates, date].sort());
        }}
      >
        <DatePicker
          label={tr ? "Tekrar izleme tarihi" : "Rewatch date"}
          value={date}
          min={first}
          max={today}
          onChange={setDate}
        />
        <Button size="sm">{tr ? "Ekle" : "Add"}</Button>
      </form>
      {dates.map((d, i) => (
        <div key={i} className="flex items-center justify-between border-b py-1">
          {displayDate(d, tr, "full")}
          <Button size="sm" variant="ghost" onClick={() => save(dates.filter((_, j) => j !== i))}>
            {tr ? "Kaldır" : "Remove"}
          </Button>
        </div>
      ))}
    </ResumeDetails>
  );
}

export function Goal({ rows, year }: { rows: VaultEntry[]; year: number }) {
  const { prefs, update } = useLibrary(),
    tr = useLang().lang === "tr";
  const goal = prefs.goals[year] ?? 0;
  const summary = wrapped(viewings(rows, prefs.rewatches), year);
  const pct = goal ? Math.min(100, Math.floor((summary.count * 100) / goal)) : 0;
  const [draft, setDraft] = useState<string | null>(null);
  const value = Number(draft);
  const valid = Number.isInteger(value) && value >= 1 && value <= 9999;
  const save = (n: number) => {
    if (update((current) => ({ goals: { ...current.goals, [year]: n } }))) setDraft(null);
  };
  const stepClass =
    "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-default disabled:opacity-40";
  const label = tr ? "İzleme hedefi" : "Viewing goal";
  return (
    <section className="my-4 space-y-3 rounded-2xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="size-5 text-gold" aria-hidden="true" />
          <div>
            <span className="block text-xs text-muted-foreground">{year}</span>
            <strong>{label}</strong>
          </div>
        </div>
        {goal > 0 && (
          <span className="rounded-full bg-gold/10 px-2 py-1 text-xs font-semibold tabular-nums text-gold">
            {tr ? "%" + pct : pct + "%"}
          </span>
        )}
      </div>
      {goal > 0 && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.min(summary.count, goal)}
          aria-valuemin={0}
          aria-valuemax={goal}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary motion-safe:transition-[width]"
            style={{ width: Math.min(100, (summary.count * 100) / goal) + "%" }}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="tabular-nums">
          <strong>
            {summary.count}
            {goal > 0 ? " / " + goal : ""}
          </strong>{" "}
          {tr ? "izleme" : "viewings"}{" "}
          <span className="text-muted-foreground">
            · {Math.floor(summary.minutes / 60)} {tr ? "sa" : "h"} {summary.minutes % 60}{" "}
            {tr ? "dk" : "min"}
          </span>
        </p>
        {draft === null && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="cursor-pointer rounded-full"
            onClick={() => setDraft(String(goal || 52))}
          >
            {goal ? <Pencil /> : <Plus />}
            {goal ? (tr ? "Hedefi düzenle" : "Edit goal") : tr ? "Hedef belirle" : "Set goal"}
          </Button>
        )}
      </div>
      {draft !== null && (
        <form
          className="space-y-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save(value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setDraft(null);
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                {tr ? "Yıllık izleme sayısı" : "Annual viewing target"}
              </p>
              <div className="flex w-fit items-center gap-1 rounded-full border bg-background p-1 focus-within:border-primary">
                <button
                  type="button"
                  aria-label={tr ? "Hedefi azalt" : "Decrease goal"}
                  className={stepClass}
                  disabled={value <= 1}
                  onClick={() => setDraft(String(value - 1))}
                >
                  <Minus size={16} />
                </button>
                <input
                  aria-label={tr ? "Yıllık hedef" : "Annual goal"}
                  className="w-16 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={draft}
                  onChange={(e) => {
                    if (/^[0-9]{0,4}$/.test(e.target.value)) setDraft(e.target.value);
                  }}
                />
                <button
                  type="button"
                  aria-label={tr ? "Hedefi artır" : "Increase goal"}
                  className={stepClass}
                  disabled={value >= 9999}
                  onClick={() => setDraft(String(value + 1))}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[12, 52, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={value === n}
                  onClick={() => setDraft(String(n))}
                  className="min-h-9 cursor-pointer rounded-full border px-3 text-xs font-medium hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {tr
              ? "Tekrar izlemeler sayılır. Hedef bu tarayıcıda saklanır."
              : "Rewatches count. Your goal is saved in this browser."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {goal > 0 && (
              <button
                type="button"
                className="mr-auto cursor-pointer py-2 text-xs text-muted-foreground hover:text-foreground hover:underline"
                onClick={() => save(0)}
              >
                {tr ? "Hedefi kaldır" : "Remove goal"}
              </button>
            )}
            <div className="ml-auto flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="cursor-pointer rounded-full"
                onClick={() => setDraft(null)}
              >
                {tr ? "İptal" : "Cancel"}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="cursor-pointer rounded-full"
                disabled={!valid}
              >
                <Check />
                {tr ? "Kaydet" : "Save"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}

export function Calendar({ rows }: { rows: VaultEntry[] }) {
  const { prefs } = useLibrary();
  const tr = useLang().lang === "tr";
  const locale = tr ? "tr-TR" : "en-US";
  const today = new Date().toLocaleDateString("sv");
  const current = today.slice(0, 7);
  const [month, setMonth] = useEntryState("diary.month", current);
  const [day, setDay] = useEntryState("diary.day", "");
  const [open, setOpen] = useState(false);
  const year = Number(month.slice(0, 4)),
    index = Number(month.slice(5)) - 1;
  const [pickerYear, setPickerYear] = useState(year);
  const label = new Date(year, index, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
  function selectMonth(y: number, m: number) {
    const next = new Date(y, m, 1);
    setMonth(next.toLocaleDateString("sv").slice(0, 7));
    setDay("");
    setOpen(false);
  }
  const all = viewings(rows, prefs.rewatches)
    .filter((r) => r.watchedOn?.startsWith(month))
    .sort((a, b) => b.watchedOn!.localeCompare(a.watchedOn!));
  const counts = new Map<string, number>();
  for (const r of all) if (r.watchedOn) counts.set(r.watchedOn, (counts.get(r.watchedOn) ?? 0) + 1);
  const selected = counts.has(day) ? day : "";
  const shown = selected ? all.filter((r) => r.watchedOn === selected) : all;
  const dateLabel = (d: string, full = false) =>
    new Date(d + "T12:00:00").toLocaleDateString(locale, {
      day: "numeric",
      month: full ? "long" : "short",
      ...(full ? { year: "numeric" } : {}),
    });
  const nav =
    "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-border bg-background/50 transition-colors hover:border-primary/50 hover:bg-primary/10 disabled:cursor-default disabled:opacity-30";
  return (
    <ResumeDetails resumeId="calendar" className="group/calendar mb-5 rounded-2xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-4 hover:bg-white/[.025] [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
          <CalendarDays className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold">
            {tr ? "İzleme takvimi" : "Watch calendar"}
          </span>
          <span className="block text-xs text-muted-foreground">
            {label} · {all.length} {tr ? "izleme" : all.length === 1 ? "viewing" : "viewings"}
          </span>
        </span>
        <ChevronDown className="size-5 text-muted-foreground transition-transform group-open/calendar:rotate-180" />
      </summary>
      <div className="grid gap-5 border-t p-3 sm:p-5 md:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              className={nav}
              disabled={month === "1000-01"}
              aria-label={tr ? "Önceki ay" : "Previous month"}
              onClick={() => selectMonth(year, index - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <Popover
              open={open}
              onOpenChange={(v) => {
                setPickerYear(year);
                setOpen(v);
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold hover:bg-secondary"
                >
                  {label}
                  <ChevronDown size={15} className="text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                aria-label={tr ? "Ay ve yıl seç" : "Select month and year"}
                className="w-[min(18rem,90vw)] rounded-2xl bg-card p-3 shadow-xl"
              >
                <div className="mb-3 flex items-center justify-between">
                  <button
                    type="button"
                    className={nav}
                    disabled={pickerYear <= 1000}
                    aria-label={tr ? "Önceki yıl" : "Previous year"}
                    onClick={() => setPickerYear(pickerYear - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <strong aria-live="polite">{pickerYear}</strong>
                  <button
                    type="button"
                    className={nav}
                    disabled={pickerYear >= 9999}
                    aria-label={tr ? "Sonraki yıl" : "Next year"}
                    onClick={() => setPickerYear(pickerYear + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {Array.from({ length: 12 }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={year === pickerYear && i === index}
                      onClick={() => selectMonth(pickerYear, i)}
                      className="cursor-pointer rounded-xl py-3 text-sm hover:bg-secondary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    >
                      {new Date(pickerYear, i, 1).toLocaleDateString(locale, { month: "long" })}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    selectMonth(Number(current.slice(0, 4)), Number(current.slice(5)) - 1)
                  }
                  className="mt-3 w-full cursor-pointer rounded-xl border bg-background py-2 text-sm font-medium hover:border-primary/50"
                >
                  {tr ? "Bu aya dön" : "This month"}
                </button>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              className={nav}
              disabled={month === "9999-12"}
              aria-label={tr ? "Sonraki ay" : "Next month"}
              onClick={() => selectMonth(year, index + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
            {(tr
              ? ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]
              : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            ).map((n) => (
              <span key={n} className="pb-2 font-medium text-muted-foreground">
                {n}
              </span>
            ))}
            {monthGrid(month).map((d, i) =>
              d ? (
                <button
                  type="button"
                  key={d}
                  disabled={!counts.has(d)}
                  aria-label={
                    dateLabel(d, true) +
                    (counts.has(d) ? " · " + counts.get(d) + (tr ? " izleme" : " viewings") : "")
                  }
                  aria-current={d === today ? "date" : undefined}
                  aria-pressed={d === selected}
                  onClick={() => setDay(selected === d ? "" : d)}
                  className={cn(
                    "relative flex h-11 flex-col items-center justify-center rounded-xl text-sm transition-colors disabled:text-muted-foreground/70",
                    d === today && "ring-1 ring-inset ring-primary",
                    d === selected
                      ? "cursor-pointer bg-primary font-semibold text-primary-foreground"
                      : counts.has(d) &&
                          "cursor-pointer bg-primary/15 font-semibold hover:bg-primary/30",
                  )}
                >
                  {Number(d.slice(-2))}
                  {counts.has(d) && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute bottom-1 flex h-2 items-center gap-0.5",
                        selected === d ? "text-white" : "text-primary",
                      )}
                    >
                      {counts.get(d)! > 3 ? (
                        <span className="text-[10px]">{counts.get(d)}×</span>
                      ) : (
                        Array.from({ length: counts.get(d)! }, (_, j) => (
                          <span key={j} className="size-1 rounded-full bg-current" />
                        ))
                      )}
                    </span>
                  )}
                </button>
              ) : (
                <span key={i} />
              ),
            )}
          </div>
        </div>
        <section className="min-w-0 rounded-xl border bg-background/50 p-3">
          <div className="mb-2 flex min-h-8 items-center justify-between gap-1">
            <h3 aria-live="polite" className="text-sm font-semibold">
              {selected ? dateLabel(selected) : tr ? "İzlenen filmler" : "Watched films"}{" "}
              <span className="ml-1 rounded-full bg-secondary px-2 py-0.5 text-xs">
                {shown.length}
              </span>
            </h3>
            {selected && (
              <button
                type="button"
                onClick={() => setDay("")}
                className="cursor-pointer rounded-full border px-3 py-1 text-xs hover:bg-secondary"
              >
                {tr ? "Tüm ay" : "Full month"}
              </button>
            )}
          </div>
          {!shown.length ? (
            <div className="flex min-h-28 flex-col items-center justify-center gap-2 text-sm text-muted-foreground md:min-h-56">
              <Clapperboard className="size-6" />
              {tr ? "Bu ay kayıt yok." : "No viewings this month."}
            </div>
          ) : (
            <div data-resume="calendar" className="max-h-80 divide-y overflow-y-auto">
              {shown.map((r, i) => (
                <Link
                  key={r.film.ref + "-" + i}
                  className="flex items-center gap-3 py-2 text-sm hover:text-primary"
                  to="/film/$ref"
                  params={{ ref: r.film.ref }}
                >
                  <Poster
                    filmRef={r.film.ref}
                    src={r.film.posterUrl}
                    title={r.film.title}
                    glow={false}
                    className="w-9 shrink-0 rounded-md"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    <FilmName filmRef={r.film.ref} title={r.film.title} />
                  </span>
                  <time dateTime={r.watchedOn!} className="shrink-0 text-xs text-muted-foreground">
                    {dateLabel(r.watchedOn!)}
                  </time>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </ResumeDetails>
  );
}
