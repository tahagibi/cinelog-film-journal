import { afterEach, expect, it, vi } from "vitest";
import { loginByHandle } from "@/lib/handle-login.server";
import { avatarSource } from "@/lib/avatar-source";
const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lookup }) }) }),
    auth: {
      admin: { getUserById: async () => ({ data: { user: { email: "film@example.invalid" } } }) },
    },
  },
}));
function login(origin = "https://cine.example") {
  return loginByHandle(
    new Request("https://cine.example/api/auth/handle", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ handle: "film", password: "test-only" }),
    }),
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it("rejects cross-origin requests before resolving a handle", async () => {
  expect((await login("https://other.example")).status).toBe(401);
  expect(lookup).not.toHaveBeenCalled();
});
it("only returns the session for the resolved account", async () => {
  lookup.mockResolvedValue({ data: { user_id: "member" } });
  const mock = vi.fn().mockImplementation(async () =>
    Response.json({
      user: { id: "member", email: "film@example.invalid" },
      access_token: "test",
      refresh_token: "test2",
    }),
  );
  vi.stubGlobal("fetch", mock);
  const result = await login();
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(await result.json()).toEqual({ access_token: "test", refresh_token: "test2" });
  lookup.mockResolvedValue({ data: { user_id: "another" } });
  expect((await login()).status).toBe(401);
});
it("uses bundled portraits only for legacy demo paths", () => {
  expect(
    avatarSource("/__l5e/assets-v1/18736a58-fb7d-4d67-a2bf-38029217960b/cinelog-avatar-noor.jpg"),
  ).toBe("/noor.svg");
  expect(avatarSource("data:image/jpeg;base64,test")).toBe("data:image/jpeg;base64,test");
  expect(avatarSource(null)).toBeNull();
});
