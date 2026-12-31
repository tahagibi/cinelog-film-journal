import { expect, it } from "vitest";
import { commentSource, commentText, notificationGroup } from "@/lib/notification-details";
import type { Notification } from "@/lib/social";
const actor = "11111111-1111-4111-8111-111111111111",
  reply = "22222222-2222-4222-8222-222222222222";
const post = actor + "_" + reply;
const n = { actor: { id: actor }, post, kind: "reply" } as Notification;
it("associates previews only with their actual actor and parent", () => {
  expect(
    commentSource({ ...n, id: "text:" + post + ":" + actor + "_" + reply + ":today" }),
  ).toEqual({ post, action: actor + "_" + reply });
  expect(commentSource({ ...n, id: "alert:reply." + actor + "." + post + "." + reply })).toEqual({
    post,
    action: actor + "_" + reply,
  });
  expect(
    commentSource({ ...n, id: "text:" + post + ":" + reply + "_" + reply + ":today" }),
  ).toBeNull();
  expect(commentSource({ ...n, review: "review", id: "reply:" + reply + ":today" })).toEqual({
    id: reply,
    review: "review",
    actor,
  });
});
it("removes thread markers and does not expose spoiler text", () => {
  expect(commentText("[↩](#comment-" + reply + ")\nMerhaba").text).toBe("Merhaba");
  expect(commentText("[↩](#comment-" + reply + ")\n[Spoiler]\nSecret")).toEqual({
    spoiler: true,
    text: "",
  });
  expect(commentText("Secret", true).text).toBe("");
});
it("separates local calendar days across a year boundary", () => {
  expect(notificationGroup("2026-12-31T23:59:00", new Date("2027-01-01T00:01:00"))).toBe(1);
});
