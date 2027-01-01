import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { exposedPassword } from "@/lib/password-check";
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("only submits a five-character range, ignores zero-count padding and checks locally", async () => {
  const input = "synthetic test fixture 849";
  const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(input));
  const hex = Buffer.from(bytes).toString("hex").toUpperCase();
  const lookup = vi.fn(async () => hex.slice(5) + ":1\r\n");
  expect(await exposedPassword(input, lookup)).toBe(true);
  expect(lookup).toHaveBeenCalledExactlyOnceWith(hex.slice(0, 5));
  expect(
    await exposedPassword(input, async () => hex.slice(5) + ":0\r\n" + "A".repeat(35) + ":9"),
  ).toBe(false);
  await expect(exposedPassword(input, async () => "unavailable")).rejects.toThrow();
});
