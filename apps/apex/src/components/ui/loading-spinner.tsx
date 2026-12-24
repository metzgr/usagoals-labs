import { Loader2 } from "lucide-react";

type PageLoadingSpinnerProps = {
  className?: string;
};

type InlineLoadingSpinnerProps = {
  className?: string;
};

export function PageLoadingSpinner({ className = "" }: PageLoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className={`flex min-h-screen items-center justify-center bg-background ${className}`.trim()}
    >
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">Loading page</span>
    </div>
  );
}

export function InlineLoadingSpinner({ className = "" }: InlineLoadingSpinnerProps) {
  return (
    <span role="status" aria-live="polite" className="inline-flex items-center">
      <Loader2 className={`h-6 w-6 animate-spin text-muted-foreground ${className}`.trim()} />
      <span className="sr-only">Loading</span>
    </span>
  );
}
