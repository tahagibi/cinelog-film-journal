import { expect, it } from "vitest";
import { afterLogin } from "./account-path";
it.each(["/film/tmdb-27205", "/review/a123-b", "/review/text_123"])("returns to %s", (path) => {
  expect(afterLogin("?next=" + encodeURIComponent(path))).toBe(path);
});
it.each([
  "//example.org",
  "/film/..",
  "/login",
  "/film/a%2fb",
  "/review/123#access_token=x",
  "https://example.org",
  "/film/1\\x",
])("ignores %s", (path) => {
  expect(afterLogin("?next=" + encodeURIComponent(path))).toBe("/feed");
});
