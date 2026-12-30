import { useCallback, useState, useEffect, type Dispatch, type SetStateAction } from "react";

// Only UI selections live here. Keep drafts, messages and account data out of history.
const entries = new Map<string, Map<string, unknown>>();
function currentKey() {
  if (typeof window === "undefined") return "";
  const state = window.history.state;
  return String(state?.__TSR_key ?? state?.key ?? "");
}
export function useEntryState<T>(field: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const key = currentKey();
  const read = () => (entries.get(key)?.has(field) ? (entries.get(key)!.get(field) as T) : initial);
  const [state, set] = useState(() => ({ key, field, value: read() }));
  if (state.key !== key || state.field !== field) set({ key, field, value: read() });
  useEffect(() => {
    if (!state.key) return;
    let record = entries.get(state.key);
    if (!record) {
      if (entries.size >= 80) entries.delete(entries.keys().next().value!);
      record = new Map();
      entries.set(state.key, record);
    }
    record.set(state.field, state.value);
  }, [state]);
  const update = useCallback<Dispatch<SetStateAction<T>>>(
    (action) =>
      set((prev) => ({
        ...prev,
        value: typeof action === "function" ? (action as (v: T) => T)(prev.value) : action,
      })),
    [],
  );
  return [state.value, update];
}
