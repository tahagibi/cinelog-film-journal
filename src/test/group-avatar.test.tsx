import { expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { GroupAvatar } from "@/components/group-avatar";
it("shows two circles, handles missing portraits, and prioritizes a custom photo", () => {
  const room = {
    name: "Cinema",
    groupFaces: [
      { name: "Ada", photo: "/a.jpg" },
      { name: "Mert", photo: "/b.jpg" },
    ],
  };
  const view = render(<GroupAvatar room={room} />);
  expect(view.container.querySelectorAll("img")).toHaveLength(2);
  fireEvent.error(view.container.querySelector('img[src="/a.jpg"]')!);
  expect(view.container.textContent).toContain("A");
  view.rerender(<GroupAvatar room={{ ...room, groupPhoto: "/group.jpg" }} />);
  expect(view.container.querySelectorAll("img")).toHaveLength(1);
  expect(view.container.querySelector("img")?.getAttribute("src")).toBe("/group.jpg");
  view.unmount();
});
