import { useRouteContext } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { community, type Board } from "@/lib/community";
export function useBoard() {
  const { session } = useRouteContext({ from: "__root__" });
  const id = session?.user.id;
  return useQuery({
    queryKey: ["bulletins", id],
    enabled: !!id,
    queryFn: () => community("cl_board", undefined),
    refetchInterval: 30000,
    staleTime: 15000,
    retry: 1,
  });
}
export function useOfficialBoard() {
  const { data } = useBoard();
  const board: Board | undefined = data;
  if (board?.blocked === false) return board;
  return null;
}
