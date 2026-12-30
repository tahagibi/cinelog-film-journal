import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    const node = React.useRef<HTMLTextAreaElement>(null);
    React.useImperativeHandle(ref, () => node.current!);
    React.useLayoutEffect(() => {
      const el = node.current;
      if (!el || window.CSS?.supports?.("field-sizing", "content")) return;
      const resize = () => {
        el.style.height = "auto";
        el.style.height = el.scrollHeight + 2 + "px";
      };
      resize();
      el.addEventListener("input", resize);
      window.addEventListener("resize", resize);
      return () => {
        el.removeEventListener("input", resize);
        window.removeEventListener("resize", resize);
      };
    }, [props.value]);
    return (
      <textarea
        className={cn(
          "flex min-h-[60px] resize-none max-h-[40dvh] overflow-y-auto [field-sizing:content] w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-sm placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={node}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
