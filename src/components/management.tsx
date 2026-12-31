import { useState, lazy, Suspense } from "react";
import { ManageContext, type ManageTarget } from "@/lib/official";
import { useOwner } from "@/hooks/use-owner";
import { CineLoading } from "./cine-loading";
const Inspect = lazy(() => import("./office").then((m) => ({ default: m.Inspect })));
export function Management({ children }: { children: React.ReactNode }) {
  const owner = useOwner();
  const [selected, select] = useState<ManageTarget | null>(null);
  const allowed = !!owner.data && !owner.error;
  return (
    <ManageContext.Provider value={allowed ? select : null}>
      {children}
      {allowed && selected && (
        <Suspense fallback={<CineLoading compact />}>
          <Inspect item={selected} close={() => select(null)} />
        </Suspense>
      )}
    </ManageContext.Provider>
  );
}
