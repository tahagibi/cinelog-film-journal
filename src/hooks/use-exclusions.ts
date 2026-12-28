import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getExclusions } from "@/lib/device.functions";
export function useExclusions(me: string | null | undefined) {
  const load = useServerFn(getExclusions);
  return (
    useQuery({
      queryKey: ["blocks", me],
      enabled: !!me,
      queryFn: () => load(),
      staleTime: 60000,
      gcTime: 0,
      retry: 1,
    }).data ?? []
  );
}
