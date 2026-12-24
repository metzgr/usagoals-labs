import { Search as SearchIcon, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Top-level search field: leading magnifier, trailing clear button whenever
 * a keyword is present. Clearing returns the field to its empty state.
 */
export function SearchInput({
  value,
  onValueChange,
  placeholder,
  className,
  inputClassName,
  autoFocus,
  ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Wrapper classes (sizing/layout). */
  className?: string;
  /** Extra classes on the input itself (e.g. height). */
  inputClassName?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <SearchIcon
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        className={cn("pl-9 pr-9", inputClassName)}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onValueChange("")}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
