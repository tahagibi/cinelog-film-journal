// In-memory blocks and like_settings tables. Row access rules are checked in the database migration.
type Row = Record<string, string>;
export const tables: Record<string, Row[]> = { blocks: [], like_settings: [] };
export const resetAccess = () => Object.values(tables).forEach((t) => t.splice(0));
export function accessTable(name: string) {
  const table = tables[name]!;
  const tests: ((r: Row) => boolean)[] = [];
  let removing = false,
    from = 0,
    to = Infinity;
  const run = () => {
    const hit = table.filter((r) => tests.every((t) => t(r)));
    if (removing) hit.forEach((r) => table.splice(table.indexOf(r), 1));
    return { data: hit.slice(from, to + 1), error: null };
  };
  const q = {
    select: () => q,
    order: () => q,
    eq: (k: string, v: string) => (tests.push((r) => r[k] === v), q),
    in: (k: string, v: string[]) => (tests.push((r) => v.includes(r[k]!)), q),
    neq: (k: string, v: string) => (tests.push((r) => r[k] !== v), q),
    or: (s: string) => {
      const parts = s.split(",").map((p) => p.split(".eq."));
      tests.push((r) => parts.some(([k, v]) => r[k!] === v));
      return q;
    },
    range: (a: number, b: number) => ((from = a), (to = b), q),
    delete: () => ((removing = true), q),
    upsert: async (row: Row, o: { onConflict: string }) => {
      const keys = o.onConflict.split(",");
      const old = table.find((r) => keys.every((k) => r[k] === row[k]));
      if (old) Object.assign(old, row);
      else table.push({ ...row });
      return { error: null };
    },
    maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
    then: (ok: (v: ReturnType<typeof run>) => unknown) => Promise.resolve(run()).then(ok),
  };
  return q;
}
