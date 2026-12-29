import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { refreshAccess } from "@/lib/access-cache";

it("drops active private data immediately even when revalidation fails", async () => {
  const client = new QueryClient();
  const key = ["profile", "showcase", "viewer", "owner"];
  client.setQueryData(key, "old");
  const observer = new QueryObserver(client, {
    queryKey: key,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      throw Error("denied");
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  const refresh = refreshAccess(client, "follow");
  expect(observer.getCurrentResult().data).toBeUndefined();
  await refresh;
  expect(observer.getCurrentResult().isError).toBe(true);
  expect(client.getQueryData(key)).toBeUndefined();
  unsubscribe();
  client.clear();
});

it("clears private history and posts without wiping personal data or unrelated conversations", async () => {
  const client = new QueryClient();
  const own = [
    ["profile", "me", "a"],
    ["vault", "history", "a", "a"],
    ["device-copy", "a"],
    ["profile", "showcase", "a", "a"],
  ];
  const shared = [
    ["post-images", "a", "id"],
    ["vault", "history", "a", "b"],
    ["reviews", "profile", "a", "b"],
    ["post-likers", "a"],
    ["text-posts", "a"],
  ];
  const dm = [
    ["private-image", "a", "room", "msg"],
    ["chat", "a", "room", "id"],
  ];
  for (const key of [...own, ...shared, ...dm]) client.setQueryData(key, "old");
  await refreshAccess(client, "follow");
  for (const key of shared) expect(client.getQueryData(key)).toBeUndefined();
  for (const key of dm) expect(client.getQueryData(key)).toBe("old");
  await refreshAccess(client, "block");
  for (const key of dm) expect(client.getQueryData(key)).toBeUndefined();
  for (const key of own) expect(client.getQueryData(key)).toBe("old");
  client.clear();
});
