import { readView, saveField, viewLimit, canSaveView } from "@/lib/view-memory";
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
  const read = () => {
    if (entries.get(key)?.has(field)) return entries.get(key)!.get(field) as T;
    const restored = key ? readView(key).fields?.[field] : undefined;
    return typeof restored === typeof initial ? (restored as T) : initial;
  };
  const [state, set] = useState(() => ({ key, field, value: read() }));
  if (state.key !== key || state.field !== field) set({ key, field, value: read() });
  useEffect(() => {
    if (!state.key) return;
    let record = entries.get(state.key);
    if (!record) {
      if (entries.size >= viewLimit) entries.delete(entries.keys().next().value!);
      record = new Map();
    }
    entries.delete(state.key);
    entries.set(state.key, record);
    if (canSaveView()) saveField(state.key, state.field, state.value);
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

// Re-fetch evicted pages under current access rules. Keep only the depth, never the rows.
export function useResumePages(
  field: string,
  query: {
    data: { pages: readonly unknown[] } | undefined;
    hasNextPage: boolean;
    isFetching: boolean;
    isError: boolean;
    fetchNextPage: () => Promise<unknown>;
  },
) {
  const [depth, remember] = useEntryState("pages." + field, 1);
  const { data, hasNextPage, isFetching, isError, fetchNextPage } = query;
  const count = data?.pages.length ?? 0;
  useEffect(() => {
    if (count > depth) remember(count);
    else if (count && count < depth && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [count, depth, hasNextPage, isFetching, isError, fetchNextPage, remember]);
}
