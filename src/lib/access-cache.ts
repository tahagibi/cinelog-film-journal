import type { QueryClient } from "@tanstack/react-query";

const protectedKeys = new Set([
  "reviews",
  "text-posts",
  "posts",
  "comments",
  "post-likers",
  "post-images",
  "share-check",
  "activity",
  "stream-updates",
  "counts",
  "follows",
  "people",
  "suggested",
  "mention-options",
  "requests",
  "films-of",
  "audience",
]);

// Invalidation alone leaves the previous response readable if the refresh fails.
export function refreshAccess(client: QueryClient, reason: "block" | "follow") {
  return Promise.all([
    client.resetQueries({
      predicate: ({ state, queryKey: [key, section, viewer, owner] }) => {
        if (key === "vault")
          return section === "together" || (section === "history" && viewer !== owner);
        if (key === "profile")
          return section !== "me" && !(section === "showcase" && viewer === owner);
        // The unavailable RPC error selects the storage-backed chat implementation.
        if (key === "social") return reason === "block" && state.error?.message !== "unavailable";
        if (key === "chat" || key === "private-image" || key === "blocks")
          return reason === "block";
        return protectedKeys.has(String(key));
      },
    }),
    client.invalidateQueries({ queryKey: ["discovery"] }),
    ...(reason === "follow" ? [client.invalidateQueries({ queryKey: ["chat"] })] : []),
  ]);
}
