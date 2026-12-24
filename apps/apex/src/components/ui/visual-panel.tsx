import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

export function VisualPanel({ className, ...props }: ComponentPropsWithoutRef<"section">) {
  return (
    <section
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-muted/60",
        className
      )}
      {...props}
    />
  );
}
