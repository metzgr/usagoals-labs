import { Link } from "react-router-dom";
import {
  Building2,
  Handshake,
  LayoutGrid,
  ListTree,
  Target,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import { RouteLoadFailure } from "@/components/ui/route-load-failure";
import { useRouteResource } from "@/hooks/use-route-resource";
import { getPlanSummary, type PlanSummary } from "@/api/client";

const loadPlanSummary = (signal: AbortSignal) => getPlanSummary(signal);

function formatMatchCount(count: number): string {
  return `${count} ${count === 1 ? "match" : "matches"}`;
}

export default function PlansDashboard() {
  const {
    data: summary,
    error,
    loading,
    retry,
  } = useRouteResource<PlanSummary | null>({
    errorMessage: "The plans summary could not be loaded. Please try again.",
    initialData: null,
    load: loadPlanSummary,
    source: "route.plans.load",
  });

  if (loading) {
    return <PageLoadingSpinner className="min-h-[60vh]" />;
  }

  if (error) {
    return (
      <RouteLoadFailure
        title="Plans Summary Unavailable"
        message={error}
        onRetry={retry}
      />
    );
  }

  const agencyCount = summary?.agency_count ?? 0;
  const planCount = summary?.plan_count ?? 0;
  const goalCount = summary?.goal_count ?? 0;
  const objectiveCount = summary?.objective_count ?? 0;
  const matchCount = summary?.match_count ?? 0;
  const agenciesWithMatches = (summary?.agencies ?? []).filter((agency) => (agency.match_count ?? 0) > 0);
  const agenciesWithoutMatches = (summary?.agencies ?? []).filter((agency) => (agency.match_count ?? 0) === 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6">
      <div className="space-y-3 pt-4">
        <h1 className="text-3xl font-bold tracking-tight">Plans</h1>
        <p className="text-sm text-muted-foreground">
          Priorities, goals, and objectives.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Building2 className="h-4 w-4" />
              <span className="text-sm">Agencies</span>
            </div>
            <div className="mt-3 text-3xl font-semibold">{agencyCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <LayoutGrid className="h-4 w-4" />
              <span className="text-sm">Plans</span>
            </div>
            <div className="mt-3 text-3xl font-semibold">{planCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Target className="h-4 w-4" />
              <span className="text-sm">Goals</span>
            </div>
            <div className="mt-3 text-3xl font-semibold">{goalCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <ListTree className="h-4 w-4" />
              <span className="text-sm">Objectives</span>
            </div>
            <div className="mt-3 text-3xl font-semibold">{objectiveCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Handshake className="h-4 w-4" />
              <span className="text-sm">Matches</span>
            </div>
            <div className="mt-3 text-3xl font-semibold">{matchCount}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5 flex items-center justify-between">
          <div>
            <div className="text-sm text-muted-foreground">Explore</div>
            <div className="mt-1 font-medium">Plans, goals, and objectives</div>
          </div>
          <Button asChild>
            <Link to="/explore">Browse</Link>
          </Button>
        </CardContent>
      </Card>

      {summary?.agencies?.length ? (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Agencies</h2>
          <div className="text-xs font-medium text-muted-foreground">With matches</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {agenciesWithMatches.map((agency) => (
              <Card key={agency.id} className="hover:bg-muted/30 transition-colors">
                <CardContent className="p-4">
                  <Link to={`/plans/goals?agency_source=${encodeURIComponent(agency.source_key || "")}`} className="block">
                    <div className="text-sm font-medium">{agency.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {agency.agency_code ? `Code ${agency.agency_code}` : agency.abbreviation}
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground">
                      {agency.goal_count} goals • {agency.objective_count} objectives • {formatMatchCount(agency.match_count)}
                    </div>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
          {agenciesWithoutMatches.length ? (
            <div className="pt-2 space-y-2">
              <div className="text-xs text-muted-foreground">No matches yet</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {agenciesWithoutMatches.map((agency) => (
                  <Card key={agency.id} className="hover:bg-muted/30 transition-colors">
                    <CardContent className="p-4">
                      <Link to={`/plans/goals?agency_source=${encodeURIComponent(agency.source_key || "")}`} className="block">
                        <div className="text-sm font-medium">{agency.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {agency.agency_code ? `Code ${agency.agency_code}` : agency.abbreviation}
                        </div>
                        <div className="mt-2 text-xs text-muted-foreground">
                          {agency.goal_count} goals • {agency.objective_count} objectives • {formatMatchCount(agency.match_count)}
                        </div>
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No agency summaries are available.
        </p>
      )}
    </div>
  );
}
