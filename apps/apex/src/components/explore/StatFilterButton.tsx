import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Stat tile that doubles as a toggleable filter control. The row may have no
 * active tile when the catalog is showing every card kind.
 */
export function StatFilterButton({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "relative flex min-w-0 flex-col justify-start gap-3 rounded-lg border p-5 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active ? "border-card bg-card" : "hover:border-card hover:bg-card"
      )}
    >
      <p className="text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
        {label}
      </p>
      {active ? (
        <span className="absolute right-4 top-4 inline-flex h-6 w-6 items-center justify-center text-foreground">
          <Check className="h-4 w-4" aria-hidden="true" />
        </span>
      ) : null}
      <p className="font-manuka text-5xl font-bold text-foreground">{value}</p>
    </button>
  );
}
