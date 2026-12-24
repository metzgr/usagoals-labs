import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Building2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import { RouteLoadFailure } from "@/components/ui/route-load-failure";
import { useRouteResource } from "@/hooks/use-route-resource";
import {
  getPressReleaseSources,
  type PressReleaseSourceSummary,
} from "@/api/client";
import { parseSearchScalar, useUrlSearchState } from "@/lib/url-search-state";

const EMPTY_SOURCES: PressReleaseSourceSummary[] = [];
const loadPressReleaseSources = (signal: AbortSignal) =>
  getPressReleaseSources(signal);

export default function PressReleaseExplorer() {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const {
    data: sources,
    error,
    loading,
    retry,
  } = useRouteResource({
    errorMessage: "Press release sources could not be loaded. Please try again.",
    initialData: EMPTY_SOURCES,
    load: loadPressReleaseSources,
    source: "route.press-releases.load",
  });
  const query = parseSearchScalar(searchParams, "q");

  const filteredSources = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter((source) => source.source.toLowerCase().includes(q));
  }, [sources, query]);

  if (loading) {
    return <PageLoadingSpinner className="min-h-[60vh]" />;
  }

  if (error) {
    return (
      <RouteLoadFailure
        title="Press Releases Unavailable"
        message={error}
        onRetry={retry}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="space-y-2 pt-4">
        <Button asChild variant="ghost" className="-ml-3">
          <Link to="/explore">Back to Plans</Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">Press Releases</h1>
        <p className="text-sm text-muted-foreground">
          Review extracted press releases by agency and inspect match attempts.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => {
            updateSearchParams({ q: event.target.value }, { replace: true });
          }}
          placeholder="Filter agencies"
          className="pl-9"
        />
      </div>

      {filteredSources.length === 0 ? (
        <p className="text-sm text-muted-foreground">No press release sources found.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSources.map((source) => (
            <Link key={source.source} to={`/explore/press-releases/${encodeURIComponent(source.source)}`}>
              <Card className="h-full transition-colors hover:bg-muted/40">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-cond text-[15px] font-semibold uppercase tracking-[0.02em]">{source.source}</div>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary" className="text-xs">
                          {source.total} releases
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {source.match_count} matches
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {source.nonmatch_count} nonmatches
                        </Badge>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
