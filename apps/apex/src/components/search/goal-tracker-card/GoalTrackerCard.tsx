import { Link } from "react-router-dom";

import { GoalTrackerCardBody } from "@/components/search/goal-tracker-card/GoalTrackerCardBody";
import { GoalTrackerCardFooter } from "@/components/search/goal-tracker-card/GoalTrackerCardFooter";
import { GoalTrackerCardHeader } from "@/components/search/goal-tracker-card/GoalTrackerCardHeader";
import type { GoalTrackerExcerpt } from "@/components/search/goal-tracker-card/GoalTrackerExcerptTicket";
import { Card } from "@/components/ui/card";
import { CursorTooltip } from "@/components/ui/cursor-tooltip";
import { cn } from "@/lib/utils";

export type SearchExcerptCardProps = {
  objectType: string;
  title: string;
  excerptCount: number;
  excerpts: GoalTrackerExcerpt[];
  showExcerpts: boolean;
  agencyName: string;
  planTitle: string;
  planHref: string;
  parentHref: string;
  query: string;
  hasMore: boolean;
  loadingMore: boolean;
  loadError: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  /** When set, the card body opens a detail view instead of navigating. */
  onMainClick?: () => void;
  className?: string;
};

export function SearchExcerptCard({
  objectType,
  title,
  excerptCount,
  excerpts,
  showExcerpts,
  agencyName,
  planTitle,
  planHref,
  parentHref,
  query,
  hasMore,
  loadingMore,
  loadError,
  onLoadMore,
  onRetry,
  onMainClick,
  className,
}: SearchExcerptCardProps) {
  const mainActionClass =
    "peer/main absolute inset-x-0 top-0 h-[112px] rounded-t-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  return (
    <Card
      className={cn(
        "group/card relative flex min-w-0 flex-col overflow-hidden rounded-lg bg-transparent shadow-none transition-colors hover:border-taupe-400/70",
        // Browse cards align in the grid at a fixed height; excerpt cards
        // grow with their stacked excerpt boxes.
        showExcerpts ? "h-auto" : "h-[172px]",
        className
      )}
    >
      <CursorTooltip content="Open preview">
        {(triggerProps) =>
          onMainClick ? (
            <button
              type="button"
              aria-label={`Open ${objectType}: ${title}`}
              className={mainActionClass}
              onClick={onMainClick}
              {...triggerProps}
            />
          ) : (
            <Link
              to={parentHref}
              aria-label={`Open ${objectType}: ${title}`}
              className={mainActionClass}
              {...triggerProps}
            />
          )
        }
      </CursorTooltip>
      <GoalTrackerCardHeader
        objectType={objectType}
        title={title}
        excerptCount={showExcerpts ? excerptCount : undefined}
      />
      <GoalTrackerCardFooter
        agencyName={agencyName}
        planTitle={planTitle}
        planHref={planHref}
        divideBelow={showExcerpts}
      />
      {showExcerpts ? (
        <GoalTrackerCardBody
          excerpts={excerpts}
          query={query}
          hasMore={hasMore}
          loadingMore={loadingMore}
          loadError={loadError}
          onLoadMore={onLoadMore}
          onRetry={onRetry}
        />
      ) : null}
    </Card>
  );
}
