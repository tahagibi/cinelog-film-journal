import { act, render, fireEvent, screen, cleanup } from "@testing-library/react";
import { it, vi, expect, afterEach } from "vitest";
import { PollPosters, Countdown } from "@/components/poll-tools";
import type { Poll } from "@/lib/social";

vi.mock("@/components/posts", () => ({ FilmPicker: () => null }));
vi.mock("@/components/poster", () => ({ Poster: () => null }));
vi.mock("@/hooks/use-chat", () => ({ useChat: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("votes for the visible slide, updates its share and withdraws only the selected vote", () => {
  const send = vi.fn();
  const p: Poll = {
    id: "p",
    owner: "u",
    phase: "voting",
    mode: "closed",
    choice: null,
    end: new Date(Date.now() + 60000).toISOString(),
    options: ["A", "B"].map((ref, i) => ({
      ref,
      title: ref,
      year: null,
      posterUrl: null,
      approved: true,
      by: "u",
      votes: i ? 1 : 2,
    })),
  };
  const card = () => (
    <PollPosters tr films={p.options} active={{ p, room: "r", send, busy: false }} />
  );
  const view = render(card());
  expect(screen.getByText("%67")).toBeVisible();
  const track = screen.getByText("B").parentElement!.parentElement!;
  Object.defineProperty(track, "clientWidth", { value: 140 });
  fireEvent.scroll(track, { target: { scrollLeft: 140 } });
  expect(screen.getByText("1 oy")).toBeVisible();
  expect(screen.getByText("%33")).toBeVisible();
  fireEvent.click(screen.getByText("Oy ver"));
  expect(send).toHaveBeenCalledWith("vote", { room: "r", poll: "p", ref: "B", withdraw: false });
  p.choice = "B";
  p.options[1]!.votes++;
  view.rerender(card());
  expect(screen.getByText("%50")).toBeVisible();
  fireEvent.click(screen.getByText("Oyumu geri çek"));
  expect(send).toHaveBeenLastCalledWith("vote", { room: "r", poll: "p", ref: "B", withdraw: true });
});
it("counts down in seconds from a shared deadline and stops at zero", () => {
  vi.useFakeTimers();
  const end = new Date(Date.now() + 3601000).toISOString();
  render(
    <>
      <Countdown end={end} tr />
      <Countdown end={end} tr />
    </>,
  );
  expect(screen.getAllByText(/01:00:01/)).toHaveLength(2);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getAllByText(/01:00:00/)).toHaveLength(2);
  act(() => {
    vi.setSystemTime(Date.parse(end));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(screen.getAllByText("Oylama bitti")).toHaveLength(2);
});
