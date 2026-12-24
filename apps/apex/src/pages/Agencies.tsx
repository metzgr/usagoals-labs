import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Building2, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PageLoadingSpinner } from "@/components/ui/loading-spinner";
import { RouteLoadFailure } from "@/components/ui/route-load-failure";
import { useRouteResource } from "@/hooks/use-route-resource";
import { parseSearchScalar, useUrlSearchState } from "@/lib/url-search-state";
import { getAgencies, type Agency } from "../api/client";

const EMPTY_AGENCIES: Agency[] = [];
const loadAgencies = (signal: AbortSignal) => getAgencies(signal);

export default function Agencies() {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const {
    data: agencies,
    error,
    loading,
    retry,
  } = useRouteResource({
    errorMessage: "The agency directory could not be loaded. Please try again.",
    initialData: EMPTY_AGENCIES,
    load: loadAgencies,
    source: "route.agencies.load",
  });
  const filter = parseSearchScalar(searchParams, "q");

  const filtered = useMemo(() => {
    if (!filter.trim()) return agencies;
    const q = filter.toLowerCase();
    return agencies.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.abbreviation.toLowerCase().includes(q) ||
        (a.agency_code ?? "").toLowerCase().includes(q)
    );
  }, [agencies, filter]);

  if (loading) {
    return <PageLoadingSpinner className="min-h-[60vh]" />;
  }

  if (error) {
    return (
      <RouteLoadFailure
        title="Agency Directory Unavailable"
        message={error}
        onRetry={retry}
      />
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Agency Directory</h1>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={filter}
          onChange={(event) => {
            updateSearchParams({ q: event.target.value }, { replace: true });
          }}
          placeholder="Filter agencies..."
          className="pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">No agencies found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((agency) => (
            <Link key={agency.id} to={`/agencies/${agency.id}`}>
              <Card className="hover:bg-muted/50 transition-colors cursor-pointer h-full">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm leading-tight">
                        {agency.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {agency.agency_code ? `Code ${agency.agency_code}` : agency.abbreviation}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary" className="text-xs">
                          {agency.goal_count} goals
                        </Badge>
                        {agency.document_count !== undefined && (
                          <Badge variant="outline" className="text-xs">
                            {agency.document_count} docs
                          </Badge>
                        )}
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
