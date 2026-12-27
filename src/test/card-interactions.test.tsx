import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi, it, expect, beforeEach, afterEach } from "vitest";
import { InteractiveCard, CardText } from "../components/card-interactions";
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function setup(liked = false, reduced = false) {
  const open = vi.fn(),
    toggle = vi.fn();
  act(() =>
    root.render(
      <InteractiveCard className="" open={open} toggle={toggle} liked={liked} reduced={reduced}>
        <CardText body="hello" tr />
        <button>Save</button>
        <a href="#user">User</a>
      </InteractiveCard>,
    ),
  );
  return { open, toggle };
}
function click(selector: string, n = 1) {
  act(() => {
    for (let i = 0; i < n; i++) host.querySelector<HTMLElement>(selector)!.click();
    vi.advanceTimersByTime(500);
  });
}
it("opens details on text and whitespace but ignores controls", () => {
  const { open, toggle } = setup();
  click("p");
  click("article");
  click("button");
  click("a");
  expect(open).toHaveBeenCalledTimes(2);
  expect(toggle).not.toHaveBeenCalled();
});
it.each([true, false])("toggles once without navigating when liked=%s", (liked) => {
  const { open, toggle } = setup(liked);
  click("p", 2);
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  expect(host.querySelector(liked ? ".card-unlike" : ".card-like")).toBeTruthy();
});
it("respects reduced motion", () => {
  const { toggle } = setup(false, true);
  click("article", 2);
  expect(toggle).toHaveBeenCalledOnce();
  expect(host.querySelector("svg")).toBeNull();
});
it("expands only clipped text without navigating", () => {
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(180);
  const { open } = setup();
  expect(host.textContent).toContain("Devamını göster");
  click("button");
  expect(host.querySelector("p")?.classList.contains("line-clamp-5")).toBe(false);
  expect(open).not.toHaveBeenCalled();
});
