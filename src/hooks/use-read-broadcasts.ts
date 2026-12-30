import { useMutation, useQueryClient } from "@tanstack/react-query";
import { community } from "@/lib/community";
export function useReadBroadcasts() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => community("cl_read_broadcasts", { ids }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["bulletins"] }),
  });
}
