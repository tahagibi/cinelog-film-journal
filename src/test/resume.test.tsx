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
import { render, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
import { ResumeDetails } from "@/components/resume-details";
import { useResumePages } from "@/hooks/use-entry-state";
it("reopens the calendar on return", () => {
  const initial = history.state;
  try {
    history.replaceState({ __TSR_key: "cal" }, "");
    const panel = (
      <ResumeDetails resumeId="month">
        <summary>Month</summary>
      </ResumeDetails>
    );
    const view = render(panel);
    const el = view.container.querySelector("details")!;
    el.open = true;
    fireEvent(el, new Event("toggle"));
    view.unmount();
    const restored = render(panel);
    expect(restored.container.querySelector("details")!.open).toBe(true);
    restored.unmount();
  } finally {
    history.replaceState(initial, "");
  }
});
it("refetches lost pages only until the saved depth and stops on errors", () => {
  const initial = history.state;
  try {
    history.replaceState({ __TSR_key: "pages" }, "");
    const fetchNextPage = vi.fn(async () => {});
    const view = renderHook(
      ({ n, failed }) =>
        useResumePages("likes", {
          data: { pages: Array(n) },
          isError: failed,
          hasNextPage: true,
          isFetching: false,
          fetchNextPage,
        }),
      { initialProps: { n: 3, failed: false } },
    );
    view.rerender({ n: 1, failed: true });
    expect(fetchNextPage).not.toHaveBeenCalled();
    for (const n of [1, 2, 3]) view.rerender({ n, failed: false });
    expect(fetchNextPage).toHaveBeenCalledTimes(2);
    view.unmount();
  } finally {
    history.replaceState(initial, "");
  }
});
