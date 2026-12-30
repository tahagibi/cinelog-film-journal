import type { ComponentProps } from "react";
import { useEntryState } from "@/hooks/use-entry-state";

export function ResumeDetails({
  resumeId,
  ...props
}: Omit<ComponentProps<"details">, "onToggle" | "open"> & { resumeId: string }) {
  const [expanded, setExpanded] = useEntryState("details." + resumeId, false);
  return (
    <details
      {...props}
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    />
  );
}
