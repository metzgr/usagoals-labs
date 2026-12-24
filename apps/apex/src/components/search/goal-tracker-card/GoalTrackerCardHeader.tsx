import { Badge } from "@/components/ui/badge";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function GoalTrackerCardHeader({
  objectType,
  title,
  excerptCount,
}: {
  objectType: string;
  title: string;
  /** Shown as a gold pill in the corner while a search is active. */
  excerptCount?: number;
}) {
  return (
    <CardHeader
      className={cn(
        "pointer-events-none h-[112px] shrink-0 gap-3 space-y-0 p-4",
        "peer-hover/main:[&_[data-pill]]:border-foreground peer-hover/main:[&_[data-pill]]:bg-foreground peer-hover/main:[&_[data-pill]]:text-background"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Badge
          data-pill
          variant="outline"
          className="h-5 rounded-full bg-background px-2 py-0 text-xs font-medium leading-5 transition-colors"
        >
          {objectType}
        </Badge>
        {excerptCount != null ? (
          <span className="inline-flex h-5 items-center text-xs font-medium leading-5 text-muted-foreground">
            {excerptCount.toLocaleString()} {excerptCount === 1 ? "match" : "matches"}
          </span>
        ) : null}
      </div>
      <CardTitle className="line-clamp-2 shrink-0 text-left font-cond text-lg font-semibold leading-6">
        {title}
      </CardTitle>
    </CardHeader>
  );
}
