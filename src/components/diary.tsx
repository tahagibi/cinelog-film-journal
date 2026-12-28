import { FilmName } from "@/components/film-name";
import { Target, Pencil, Plus, Minus, Check } from "lucide-react";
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
  const dates = prefs.rewatches[id] ?? [];
  const save = (next: string[]) => update({ rewatches: { ...prefs.rewatches, [id]: next } });
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {tr ? "Tekrar izledim" : "Log a rewatch"} · {dates.length + 1} {tr ? "izleme" : "viewings"}
      </summary>
      <p className="my-2 text-muted-foreground">
        {tr ? "İlk izleme" : "First watch"} · {first} ·{" "}
        {tr ? "Ek tarihler bu tarayıcıda saklanır." : "Extra dates are saved in this browser."}
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (date && date >= first && date <= today) save([...dates, date].sort());
        }}
      >
        <input
          required
          aria-label={tr ? "Tekrar izleme tarihi" : "Rewatch date"}
          type="date"
          value={date}
          min={first}
          max={today}
          className="rounded border bg-card p-2 [color-scheme:dark]"
          onChange={(e) => setDate(e.target.value)}
        />
        <Button size="sm">{tr ? "Ekle" : "Add"}</Button>
      </form>
      {dates.map((d, i) => (
        <div key={i} className="flex items-center justify-between border-b py-1">
          {d}
          <Button size="sm" variant="ghost" onClick={() => save(dates.filter((_, j) => j !== i))}>
            {tr ? "Kaldır" : "Remove"}
          </Button>
        </div>
      ))}
    </details>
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
  const { prefs } = useLibrary(),
    tr = useLang().lang === "tr";
  const [month, setMonth] = useState(new Date().toLocaleDateString("sv").slice(0, 7)),
    [day, setDay] = useState("");
  const all = viewings(rows, prefs.rewatches)
    .filter((r) => r.watchedOn?.startsWith(month))
    .sort((a, b) => b.watchedOn!.localeCompare(a.watchedOn!));
  const counts = new Map<string, number>();
  for (const r of all) if (r.watchedOn) counts.set(r.watchedOn, (counts.get(r.watchedOn) ?? 0) + 1);
  return (
    <details className="mb-5 rounded-xl border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        {tr ? "İzleme takvimi" : "Watch calendar"}
      </summary>
      <div className="mx-auto mt-4 max-w-lg">
        <input
          type="month"
          aria-label={tr ? "Ay" : "Month"}
          value={month}
          onChange={(e) => {
            if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) {
              setMonth(e.target.value);
              setDay("");
            }
          }}
          className="rounded border bg-background p-2 [color-scheme:dark]"
        />
        <div className="my-3 grid grid-cols-7 gap-1 text-center text-xs">
          {(tr
            ? ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa"]
            : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
          ).map((n) => (
            <span key={n}>{n}</span>
          ))}
          {monthGrid(month).map((d, i) =>
            d ? (
              <button
                key={d}
                disabled={!counts.has(d)}
                aria-pressed={d === day}
                onClick={() => setDay(day === d ? "" : d)}
                className={
                  "min-h-11 rounded-md disabled:text-muted-foreground " +
                  (d === day
                    ? "bg-primary text-primary-foreground"
                    : counts.has(d)
                      ? "bg-primary/20"
                      : "")
                }
              >
                {Number(d.slice(-2))}
                {counts.has(d) && <strong className="block">{counts.get(d)} ×</strong>}
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
        {!all.length && <p>{tr ? "Bu ay kayıt yok." : "No viewings this month."}</p>}
        {all
          .filter((r) => !day || r.watchedOn === day)
          .map((r, i) => (
            <Link
              key={i}
              className="block border-t py-2 text-sm hover:underline"
              to="/film/$ref"
              params={{ ref: r.film.ref }}
            >
              {r.watchedOn} · <FilmName filmRef={r.film.ref} title={r.film.title} inline />
            </Link>
          ))}
      </div>
    </details>
  );
}
