import { it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEntryState } from "@/hooks/use-entry-state";
it("restores selections by history entry without applying them to a new profile visit", () => {
  const initial = history.state;
  try {
    history.replaceState({ __TSR_key: "profile-a" }, "");
    const useView = () => useEntryState("tab", "posts");
    const first = renderHook(useView);
    act(() => first.result.current[1]("watched"));
    first.unmount();
    history.replaceState({ __TSR_key: "profile-b" }, "");
    const next = renderHook(useView);
    expect(next.result.current[0]).toBe("posts");
    history.replaceState({ __TSR_key: "profile-a" }, "");
    next.rerender();
    expect(next.result.current[0]).toBe("watched");
    next.unmount();
  } finally {
    history.replaceState(initial, "");
  }
});
