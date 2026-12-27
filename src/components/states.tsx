import { useLang } from "@/lib/i18n";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[14px] border border-dashed border-border bg-card/50 px-6 py-10 text-center">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {children ? (
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{children}</p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useLang();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-primary/40 bg-primary/10 px-4 py-3 text-sm"
    >
      <span>{message}</span>
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t("Try again")}
        </Button>
      ) : null}
    </div>
  );
}

export function PosterRowSkeleton({ count, className }: { count: number; className?: string }) {
  const { t } = useLang();
  return (
    <div className={className} aria-busy="true" aria-label={t("Loading films")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full rounded-[10px]" />
          <Skeleton className="mt-3 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function ReviewSkeleton({ className }: { className?: string }) {
  const { t } = useLang();
  return (
    <div
      className={cn("flex gap-5 rounded-[14px] border border-border bg-card p-5", className)}
      aria-busy="true"
      aria-label={t("Loading review")}
    >
      <Skeleton className="h-[128px] w-[86px] shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1 space-y-3 [&>*]:max-w-full">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}

export const POSTER_GRID =
  "grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6";
