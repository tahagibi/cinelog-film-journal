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
  const pct = goal ? Math.round((summary.count * 100) / goal) : 0;
  return (
    <section className="my-4 space-y-2 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>
          {year} · {tr ? "İzleme hedefi" : "Viewing goal"}
        </strong>
        {goal > 0 && <span className="text-gold">{pct}%</span>}
      </div>
      {goal > 0 && (
        <progress
          aria-label={tr ? "Hedef" : "Goal"}
          className="block w-full accent-primary"
          max={goal}
          value={Math.min(summary.count, goal)}
        />
      )}
      <p>
        {summary.count}
        {goal > 0 ? " / " + goal : ""} {tr ? "izleme" : "viewings"} ·{" "}
        {Math.floor(summary.minutes / 60)} {tr ? "sa" : "h"} {summary.minutes % 60}{" "}
        {tr ? "dk" : "min"}
      </p>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">
          {goal ? (tr ? "Hedefi düzenle" : "Edit goal") : tr ? "Hedef belirle" : "Set goal"}
        </summary>
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(new FormData(e.currentTarget).get("goal"));
            if (Number.isInteger(n) && n >= 0 && n <= 9999)
              update({ goals: { ...prefs.goals, [year]: n } });
          }}
        >
          <input
            key={year + ":" + goal}
            className="w-20 rounded border bg-background px-2"
            name="goal"
            aria-label={tr ? "Yıllık hedef" : "Annual goal"}
            type="number"
            min="0"
            max="9999"
            required
            defaultValue={goal || ""}
          />
          <Button size="sm">{tr ? "Kaydet" : "Save"}</Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">
          {tr
            ? "0 hedefi kaldırır. Tekrarlar dahildir. Hedef bu tarayıcıya özeldir."
            : "Set 0 to clear. Includes rewatches. Goal saved in this browser."}
        </p>
      </details>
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
              {r.watchedOn} · {r.film.title}
            </Link>
          ))}
      </div>
    </details>
  );
}
