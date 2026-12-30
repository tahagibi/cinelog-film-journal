import { useQuery } from "@tanstack/react-query";
import { useMe } from "@/hooks/use-me";
import { community } from "@/lib/community";
export function useOwner() {
  const { userId } = useMe();
  return useQuery({
    queryKey: ["console-owner", userId],
    enabled: !!userId,
    queryFn: () => community("cl_is_owner", undefined),
    staleTime: 60000,
    retry: 1,
  });
}
