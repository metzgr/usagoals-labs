import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { FileSearch, MapPin } from "lucide-react";

import type { SearchResult } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import {
  equivalentSearchText,
  escapeSearchRegex,
  searchHighlightRegex,
} from "@/lib/search-text";
import { cn } from "@/lib/utils";

export { escapeSearchRegex };

export function HighlightedSearchText({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const parts = text.split(searchHighlightRegex(needle));
  return (
    <>
      {parts.map((part, index) =>
        equivalentSearchText(part, needle) ? (
          <mark
            key={`${part}-${index}`}
            className="rounded-sm bg-secondary px-0.5 text-foreground"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={`${part}-${index}`}>{part}</Fragment>
        )
      )}
    </>
  );
}

export function searchResultLabel(result: SearchResult) {
  if (result.type === "goal") {
    return ["Goal", result.goal_number].filter(Boolean).join(" ");
  }
  if (result.type === "objective") {
    return ["Objective", result.objective_number].filter(Boolean).join(" ");
  }
  if (result.type === "measure") return result.element_label || "Measure";
  return result.element_label || result.element_type?.replace(/_/g, " ") || "Plan element";
}

function SearchCardBody({
  result,
  query,
  showPlanMetadata,
  compact,
}: {
  result: SearchResult;
  query: string;
  showPlanMetadata: boolean;
  compact: boolean;
}) {
  const hierarchy = [result.parent_goal, result.parent_objective].filter(Boolean).join(" · ");

  if (compact) {
    return (
      <Card className="flex h-full min-h-64 flex-col border-0 shadow-none transition-colors hover:bg-muted/60">
        <CardHeader className="shrink-0 gap-0 p-4 pb-0">
          <div className="flex h-6 min-w-0 items-center justify-between gap-3">
            <Badge variant="secondary" className="max-w-[calc(100%_-_5rem)] shrink truncate">
              {searchResultLabel(result)}
            </Badge>
            {result.source_page ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                <MapPin className="size-3" aria-hidden="true" />
                Page {result.source_page}
              </span>
            ) : null}
          </div>
          <CardTitle className="mt-3 min-h-10 line-clamp-2 text-sm leading-5 tracking-normal">
            {result.title || result.name || "Untitled excerpt"}
          </CardTitle>
          <div className="mt-2 min-h-5">
            {hierarchy ? (
              <CardDescription className="line-clamp-1 text-xs leading-5">
                {hierarchy}
              </CardDescription>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="flex-1 p-4 pb-3 pt-2">
          <p className="line-clamp-4 text-xs leading-5 text-muted-foreground">
            <HighlightedSearchText
              text={result.excerpt || result.description || ""}
              query={query}
            />
          </p>
        </CardContent>
        {showPlanMetadata ? (
          <CardFooter className="mx-4 mt-auto flex shrink-0 flex-col items-start gap-0.5 border-t p-0 py-3 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">
              {result.agency_abbreviation || result.agency_name || "Agency unavailable"}
            </span>
            <span className="w-full truncate">{result.document_title || "Strategic plan"}</span>
          </CardFooter>
        ) : null}
      </Card>
    );
  }

  return (
    <Card className="h-full shadow-none transition-colors hover:bg-muted/60">
      <CardHeader className="gap-2 p-5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="secondary">{searchResultLabel(result)}</Badge>
          {result.source_page ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3" aria-hidden="true" />
              Page {result.source_page}
            </span>
          ) : null}
        </div>
        <CardTitle className="text-base leading-snug">
          {result.title || result.name || "Untitled excerpt"}
        </CardTitle>
        {hierarchy ? (
          <CardDescription className="line-clamp-2">{hierarchy}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 p-5 pt-0">
        <p className="text-sm leading-6 text-muted-foreground">
          <HighlightedSearchText text={result.excerpt || result.description || ""} query={query} />
        </p>
        {showPlanMetadata ? (
          <div className="mt-auto flex flex-col gap-0.5 border-t pt-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {result.agency_abbreviation || result.agency_name || "Agency unavailable"}
            </span>
            <span>{result.document_title || "Strategic plan"}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function SearchResultCard({
  result,
  query,
  onSelect,
  showPlanMetadata = true,
  compact = false,
}: {
  result: SearchResult;
  query: string;
  onSelect?: (result: SearchResult) => void;
  showPlanMetadata?: boolean;
  compact?: boolean;
}) {
  const body = (
    <SearchCardBody
      result={result}
      query={query}
      showPlanMetadata={showPlanMetadata}
      compact={compact}
    />
  );
  if (onSelect) {
    return (
      <button
        type="button"
        className="block h-full w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={() => onSelect(result)}
      >
        {body}
      </button>
    );
  }
  return (
    <Link
      className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      to={result.profile_href || "/plans"}
    >
      {body}
    </Link>
  );
}

export function SearchExcerptList({
  query,
  results,
  total,
  ready,
  loading,
  loadingMore,
  error,
  hasMore,
  onLoadMore,
  onSelect,
  showPlanMetadata = true,
  layout = "list",
  className,
}: {
  query: string;
  results: SearchResult[];
  total?: number;
  ready: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  onLoadMore: () => void;
  onSelect?: (result: SearchResult) => void;
  showPlanMetadata?: boolean;
  layout?: "list" | "catalog";
  className?: string;
}) {
  const catalog = layout === "catalog";
  let content: ReactNode;
  if (!ready) {
    content = catalog ? null : (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-8 text-center">
        <FileSearch className="size-9 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">Search the strategy corpus</p>
          <p className="text-sm text-muted-foreground">Type at least two characters to find excerpts.</p>
        </div>
      </div>
    );
  } else if (loading && results.length === 0) {
    content = (
      <div className="flex min-h-64 items-center justify-center">
        <InlineLoadingSpinner className="size-5" />
      </div>
    );
  } else if (error && results.length === 0) {
    content = (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {error}
      </div>
    );
  } else if (results.length === 0) {
    content = (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No source excerpts match “{query}”.
      </div>
    );
  } else {
    content = (
      <div
        className={cn(
          "gap-3",
          catalog
            ? "grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3"
            : "flex flex-col"
        )}
      >
        {results.map((result) => (
          <SearchResultCard
            key={`${result.type}-${result.id}`}
            result={result}
            query={query}
            onSelect={onSelect}
            showPlanMetadata={showPlanMetadata}
            compact={catalog}
          />
        ))}
        {error ? (
          <p className={cn("text-sm text-muted-foreground", catalog && "md:col-span-2 2xl:col-span-3")}>
            {error}
          </p>
        ) : null}
        {hasMore ? (
          <Button
            variant="outline"
            disabled={loadingMore}
            onClick={onLoadMore}
            className={cn(catalog && "md:col-span-2 2xl:col-span-3")}
          >
            {loadingMore ? <InlineLoadingSpinner className="size-4" /> : null}
            Load more excerpts
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <section className={cn("flex flex-col gap-4", className)} aria-live="polite">
      {ready ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            {catalog
              ? `${total ?? 0} ${total === 1 ? "excerpt" : "excerpts"}`
              : "Excerpts"}
          </h2>
          {!catalog ? (
            <span className="text-sm tabular-nums text-muted-foreground">
              {total ?? 0} {total === 1 ? "match" : "matches"}
            </span>
          ) : null}
        </div>
      ) : null}
      {content}
    </section>
  );
}
