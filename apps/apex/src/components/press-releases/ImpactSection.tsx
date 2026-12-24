import type { ReactNode } from "react";
import type { Users } from "lucide-react";

// Shared by PressReleaseReviewPanel (aggregated impact across a release's
// wins) and WinsPanel (a single win's own impact) — both render the same
// icon + title + "None identified" fallback shell around a list of badges.
export function ImpactSection({
  icon: Icon,
  title,
  isEmpty,
  children,
}: {
  icon: typeof Users;
  title: string;
  isEmpty: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </div>
      {isEmpty ? (
        <p className="text-xs text-muted-foreground">None identified</p>
      ) : (
        children
      )}
    </div>
  );
}
