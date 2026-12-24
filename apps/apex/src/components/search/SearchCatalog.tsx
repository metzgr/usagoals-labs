import { useCallback, useEffect, useRef, useState } from "react";

import {
  searchGroupExcerpts,
  type SearchCatalogGroup,
  type SearchResult,
} from "@/api/client";
import {
  isRequestCancelled,
  LatestRequestController,
} from "@/api/request-resilience";
import { SearchExcerptCard } from "@/components/search/goal-tracker-card/GoalTrackerCard";
import type { GoalTrackerExcerpt } from "@/components/search/goal-tracker-card/GoalTrackerExcerptTicket";
import { Button } from "@/components/ui/button";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import type { A11Part6Term } from "@/lib/a11-goal-terms";
import { capitalizeInitial } from "@/lib/display-text";
import { cn } from "@/lib/utils";

const EXCERPT_BATCH_SIZE = 10;

export function buildGroupExcerptFilters(offset: number, a11Term?: A11Part6Term) {
  return {
    a11_term: a11Term,
    limit: EXCERPT_BATCH_SIZE,
    offset,
  };
}

function groupLabel(group: SearchCatalogGroup) {
  return group.kind.charAt(0).toUpperCase() + group.kind.slice(1);
}

export function catalogGroupKey(group: SearchCatalogGroup) {
  return `${group.kind}-${group.entity_type}-${group.id}`;
}

function excerptKey(result: SearchResult) {
  return `${result.type}-${result.id}`;
}

// The excerpt text usually IS the parent's title, so echoing the title above
// it reads as a stutter — label the ticket with where the excerpt lives in
// the plan's structure instead.
function structuralLabel(result: SearchResult): string {
  if (result.type === "plan") return "Plan title";
  if (result.type === "goal") {
    const number = result.goal_number;
    if (!number) return "Goal";
    return /^[a-z]/i.test(number) ? number : `Goal ${number}`;
  }
  if (result.type === "objective") {
    const number = result.objective_number;
    return number ? `Objective ${number}` : "Objective";
  }
  if (result.type === "measure") return "Measure";
  const label = result.element_label || (result.element_type || "").replace(/_/g, " ");
  return label || "Excerpt";
}

function catalogExcerpt(result: SearchResult): GoalTrackerExcerpt {
  const title = result.title || result.name || "Untitled excerpt";
  const excerpt = result.excerpt || result.description || title;
  return {
    id: excerptKey(result),
    parentTitle: structuralLabel(result),
    text: excerpt,
    href: result.profile_href || "/plans",
  };
}

export function SearchCatalogCard({
  a11Term,
  group,
  query,
  onOpenDetail,
}: {
  a11Term?: A11Part6Term;
  group: SearchCatalogGroup;
  query: string;
  /** When set, clicking the card body opens a detail view instead of navigating. */
  onOpenDetail?: (group: SearchCatalogGroup) => void;
}) {
  const searching = query.trim().length >= 2;
  const displayTitle = group.kind === "measure" ? capitalizeInitial(group.title) : group.title;
  const [excerpts, setExcerpts] = useState(group.excerpts);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const requestController = useRef<LatestRequestController | null>(null);
  if (requestController.current === null) {
    requestController.current = new LatestRequestController();
  }

  useEffect(() => {
    requestController.current!.cancel();
    setExcerpts(group.excerpts);
    setLoadingMore(false);
    setLoadError(false);
    return () => requestController.current!.cancel();
  }, [a11Term, group.entity_type, group.id, group.kind, query]);

  const loadMore = useCallback(async () => {
    if (loadingMore || excerpts.length >= group.excerpt_count) return;
    const request = requestController.current!.start();
    setLoadingMore(true);
    setLoadError(false);
    try {
      const next = await searchGroupExcerpts(
        query,
        group.kind,
        group.entity_type,
        group.id,
        buildGroupExcerptFilters(excerpts.length, a11Term),
        request.signal
      );
      if (!request.isCurrent()) return;
      setExcerpts((current) => {
        const seen = new Set(current.map(excerptKey));
        return [...current, ...next.results.filter((result) => !seen.has(excerptKey(result)))];
      });
    } catch (error: unknown) {
      if (request.isCurrent() && !isRequestCancelled(error, request.signal)) {
        setLoadError(true);
      }
    } finally {
      if (request.isCurrent()) {
        setLoadingMore(false);
        request.finish();
      }
    }
  }, [
    a11Term,
    excerpts.length,
    group.excerpt_count,
    group.entity_type,
    group.id,
    group.kind,
    loadingMore,
    query,
  ]);

  return (
    <SearchExcerptCard
      objectType={groupLabel(group)}
      title={displayTitle}
      excerptCount={group.excerpt_count}
      excerpts={excerpts.map(catalogExcerpt)}
      showExcerpts={searching}
      agencyName={group.agency_name || group.agency_abbreviation || "Agency unavailable"}
      planTitle={group.document_title}
      planHref={`/extraction/${group.document_id}`}
      parentHref={group.profile_href}
      query={query}
      hasMore={searching && excerpts.length < group.excerpt_count}
      loadingMore={loadingMore}
      loadError={loadError}
      onLoadMore={() => void loadMore()}
      onRetry={() => void loadMore()}
      onMainClick={onOpenDetail ? () => onOpenDetail(group) : undefined}
    />
  );
}

export function SearchCatalog({
  a11Term,
  query,
  groups,
  totalExcerpts,
  totalGroups,
  ready,
  loading,
  error,
  page,
  totalPages,
  onPreviousPage,
  onNextPage,
  layout = "grid",
  showSummary = true,
  onOpenDetail,
}: {
  a11Term?: A11Part6Term;
  query: string;
  groups: SearchCatalogGroup[];
  totalExcerpts?: number;
  totalGroups?: number;
  ready: boolean;
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  onPreviousPage: () => void;
  onNextPage: () => void;
  /** "grid" is the multi-column catalog; "list" stacks cards full-width. */
  layout?: "grid" | "list";
  /** Hide the excerpt/card tally when the host page has its own count. */
  showSummary?: boolean;
  /** When set, clicking a card body opens a detail view instead of navigating. */
  onOpenDetail?: (group: SearchCatalogGroup) => void;
}) {
  const searching = query.trim().length >= 2;
  const masonry = searching && layout === "grid";
  if (!ready) return null;

  if (loading && groups.length === 0) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <InlineLoadingSpinner className="size-5" />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        {error || (searching ? `No matches found for “${query}”` : "No cards available.")}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-6" aria-live="polite">
      {showSummary ? (
        <h1 className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
          {searching
            ? `${(totalExcerpts ?? 0).toLocaleString()} ${totalExcerpts === 1 ? "match" : "matches"}`
            : `${(totalGroups ?? 0).toLocaleString()} ${totalGroups === 1 ? "card" : "cards"}`}
        </h1>
      ) : null}
      <div
        data-catalog-layout={masonry ? "masonry" : layout}
        className={cn(
          masonry
            ? "columns-1 gap-4 md:columns-2 xl:columns-3 min-[1920px]:columns-4 [&>*]:mb-6 [&>*]:break-inside-avoid"
            : "grid grid-cols-1",
          !masonry &&
            (layout === "list"
              ? "gap-4"
              : "gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3 min-[1920px]:grid-cols-4")
        )}
      >
        {groups.map((group) => (
          <SearchCatalogCard
            key={catalogGroupKey(group)}
            a11Term={a11Term}
            group={group}
            query={query}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </div>
      {error ? <p className="text-sm text-muted-foreground">{error}</p> : null}
      {totalPages > 1 ? (
        <nav className="flex items-center justify-center gap-3" aria-label="Catalog pagination">
          <Button
            variant="outline"
            size="sm"
            disabled={loading || page === 0}
            onClick={onPreviousPage}
          >
            Previous
          </Button>
          <span className="min-w-24 text-center text-xs text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || page >= totalPages - 1}
            onClick={onNextPage}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
