import {
  GoalTrackerExcerptTicket,
  type GoalTrackerExcerpt,
} from "@/components/search/goal-tracker-card/GoalTrackerExcerptTicket";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";

export function GoalTrackerCardBody({
  excerpts,
  query,
  hasMore,
  loadingMore,
  loadError,
  onLoadMore,
  onRetry,
}: {
  excerpts: GoalTrackerExcerpt[];
  query: string;
  hasMore: boolean;
  loadingMore: boolean;
  loadError: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
}) {
  return (
    <CardContent
      className="relative z-10 shrink-0 px-4 pb-4 pt-4"
      data-card-excerpts
    >
      <div className="flex flex-col gap-2" role="list" aria-label={`Matches for ${query}`}>
        {excerpts.map((excerpt) => (
          <div key={excerpt.id} role="listitem">
            <GoalTrackerExcerptTicket excerpt={excerpt} query={query} />
          </div>
        ))}
      </div>
      {loadingMore ? (
        <div className="flex items-center justify-center px-4 py-3">
          <InlineLoadingSpinner className="size-3.5" />
        </div>
      ) : hasMore ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 h-7 w-full text-xs text-muted-foreground hover:text-foreground"
          onClick={onLoadMore}
        >
          More matches
        </Button>
      ) : null}
      {loadError ? (
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-muted-foreground">
          <span>Could not load matches.</span>
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}
    </CardContent>
  );
}
