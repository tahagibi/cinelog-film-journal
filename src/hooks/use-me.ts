import { useQuery } from "@tanstack/react-query";

import { useRouteContext } from "@tanstack/react-router";
import { ensureProfile, myFollowLinks, pendingRequests } from "@/lib/api";

/** The signed-in member: their id as soon as the session is known, their profile once loaded. */
export function useMe() {
  const { session } = useRouteContext({ from: "__root__" });
  const user = session?.user ?? null;
  const profile = useQuery({
    queryKey: ["profile", "me", user?.id],
    queryFn: () => ensureProfile(user!),
    enabled: !!user,
    staleTime: 60_000,
  });
  return {
    userId: user?.id ?? null,
    user,
    profile: profile.data ?? null,
    profileError: profile.isError,
  };
}

/** Who I follow (accepted) and who I asked to follow (pending). */
export function useFollowLinks() {
  const { userId } = useMe();
  return useQuery({
    queryKey: ["follows", "mine", userId],
    queryFn: () => myFollowLinks(userId!),
    enabled: !!userId,
  });
}

export function usePendingRequests() {
  const { userId } = useMe();
  return useQuery({
    queryKey: ["requests", userId],
    queryFn: () => pendingRequests(userId!),
    staleTime: 15000,
    refetchInterval: 60000,
    enabled: !!userId,
  });
}
