import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, XAxis, YAxis } from "recharts";

import { Badge } from "@/components/ui/badge";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { getWinImpactMatches, type WinImpactMatch, type WinImpactMatchFilters } from "@/api/client";
import type { ArticleSelection } from "@/pages/PlanProfile";

type ConfidenceLevel = "high" | "medium" | "low" | string;

type ImpactCountRow = { name: string; count: number };

const CONFIDENCE_LABELS: Record<string, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

const CONFIDENCE_VARIANTS: Record<string, "default" | "secondary" | "outline"> = {
  high: "default",
  medium: "secondary",
  low: "outline",
};

const DEFAULT_CHART_CONFIG = {
  count: {
    label: "Wins",
    color: "hsl(var(--foreground))",
  },
} satisfies ChartConfig;

const POPULATION_CHART_CONFIG = {
  count: {
    label: "Wins",
    color: "hsl(var(--muted-foreground))",
  },
} satisfies ChartConfig;

function confidenceVariant(confidence?: ConfidenceLevel | null) {
  if (!confidence) return "outline";
  return CONFIDENCE_VARIANTS[String(confidence).toLowerCase()] || "outline";
}

function confidenceLabel(confidence?: ConfidenceLevel | null) {
  if (!confidence) return "Unknown";
  return CONFIDENCE_LABELS[String(confidence).toLowerCase()] || String(confidence);
}

function ScopeChips({ scopes }: { scopes: string[] }) {
  if (scopes.length === 0) {
    return (
      <Badge variant="secondary" className="whitespace-nowrap">
        unknown
      </Badge>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {scopes.map((scope) => (
        <Badge key={scope} variant="secondary" className="whitespace-nowrap">
          {scope}
        </Badge>
      ))}
    </div>
  );
}

function LoadMoreFooter({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="h-px w-24 bg-border" />
      <button
        type="button"
        className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        onClick={onClick}
      >
        {label}
      </button>
    </div>
  );
}

function selectionSummary(selection: ArticleSelection) {
  if (selection.type === "plan") {
    return { label: "Agency overview", detail: "All matched wins in scope." };
  }
  if (selection.type === "goal") {
    return {
      label: `Goal ${selection.goal.number || ""}`.trim(),
      detail: selection.goal.title,
    };
  }
  if ("objective" in selection && selection.objective) {
    return {
      label: `Objective ${selection.objective.number || ""}`.trim(),
      detail: selection.objective.title,
    };
  }
  return { label: "Agency overview", detail: "All matched wins in scope." };
}

function filterMatchesBySelection(matches: WinImpactMatch[], selection: ArticleSelection) {
  if (selection.type === "plan") return matches;
  if (selection.type === "goal") {
    return matches.filter((match) => match.goal_id === selection.goal.id);
  }
  if (selection.type === "objective") {
    return matches.filter((match) => match.objective_id === selection.objective.id);
  }
  if ("objective" in selection && selection.objective) {
    return matches.filter((match) => match.objective_id === selection.objective?.id);
  }
  if ("goal" in selection && selection.goal) {
    const goalId = selection.goal.id;
    return matches.filter((match) => match.goal_id === goalId);
  }
  return matches;
}

function matchSearchText(match: WinImpactMatch) {
  const segments = [
    match.scope_tag,
    match.status,
    match.rationale,
    ...(match.geographies || []).map((geo) => geo.geography),
    ...(match.populations || []).map((pop) => pop.population),
    ...(match.key_stats || []).map((stat) => stat.stat),
    ...(match.organization_mentions || []).map((org) => org.mention_text || org.agency_name || ""),
  ];
  return segments.filter(Boolean).join(" ").toLowerCase();
}

function tallyCounts(items: string[]): ImpactCountRow[] {
  const counts = new Map<string, number>();
  items.forEach((label) => {
    const key = label.trim();
    if (!key) return;
    if (!counts.has(key)) counts.set(key, 0);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function SummaryCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-2 text-2xl font-semibold text-foreground">{value}</div>
    </div>
  );
}

function ImpactChartCard({
  title,
  description,
  data,
  config,
  chartHeight,
  yAxisWidth = 140,
  footer,
}: {
  title: string;
  description: string;
  data: ImpactCountRow[];
  config: ChartConfig;
  chartHeight?: number;
  yAxisWidth?: number;
  footer?: React.ReactNode;
}) {
  const maxValue = Math.max(...data.map((row) => row.count), 0);
  if (data.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        <p className="mt-6 text-sm text-muted-foreground">No impact data captured yet.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <ChartContainer config={config} className="mt-4 w-full" style={{ height: chartHeight ?? 288 }}>
        <BarChart
          accessibilityLayer
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
        >
          <XAxis type="number" hide domain={[0, Math.max(maxValue, 1)]} />
          <YAxis
            dataKey="name"
            type="category"
            width={yAxisWidth}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
          />
          <Bar dataKey="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
      {footer ? <div className="mt-3">{footer}</div> : null}
    </div>
  );
}

function DataTable({
  title,
  description,
  headers,
  rows,
}: {
  title: string;
  description: string;
  headers: string[];
  rows: Array<Array<React.ReactNode>>;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">No rows available yet.</p>
      ) : (
        <div className="mt-4">
          <Table>
            <TableHeader>
              <TableRow>
                {headers.map((header) => (
                  <TableHead key={header}>{header}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, rowIndex) => (
                <TableRow key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <TableCell key={cellIndex}>{cell}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default function WinImpactPanel({
  selection,
  query,
  agencyId,
  className,
}: {
  selection: ArticleSelection;
  query: string;
  agencyId?: number | null;
  className?: string;
}) {
  const [matches, setMatches] = useState<WinImpactMatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [geographyRowsVisible, setGeographyRowsVisible] = useState(10);
  const [populationRowsVisible, setPopulationRowsVisible] = useState(10);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => {
    let isMounted = true;
    if (!agencyId) {
      setMatches([]);
      setIsLoading(false);
      setLoadError(null);
      return;
    }

    const filters: WinImpactMatchFilters = { agency_id: agencyId };
    if (selection.type === "goal") {
      filters.goal_id = selection.goal.id;
    } else if (selection.type === "objective") {
      filters.objective_id = selection.objective.id;
    } else if ("objective" in selection && selection.objective) {
      filters.objective_id = selection.objective.id;
    }

    setIsLoading(true);
    setLoadError(null);
    getWinImpactMatches(filters)
      .then((data) => {
        if (!isMounted) return;
        setMatches(data);
        setIsLoading(false);
      })
      .catch((error) => {
        if (!isMounted) return;
        console.error("Failed to load win impact matches", error);
        setLoadError("Unable to load win impact data.");
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [agencyId, selection]);

  const scopedMatches = useMemo(() => filterMatchesBySelection(matches, selection), [matches, selection]);
  const filteredMatches = useMemo(() => {
    if (!normalizedQuery) return scopedMatches;
    return scopedMatches.filter((match) => matchSearchText(match).includes(normalizedQuery));
  }, [normalizedQuery, scopedMatches]);
  useEffect(() => {
    setGeographyRowsVisible(10);
    setPopulationRowsVisible(10);
  }, [filteredMatches]);

  const summary = useMemo(() => {
    const geographies = new Set<string>();
    const populations = new Set<string>();
    const organizations = new Set<string>();
    filteredMatches.forEach((match) => {
      match.geographies?.forEach((geo) => geographies.add(geo.geography));
      match.populations?.forEach((pop) => populations.add(pop.population));
      match.organization_mentions?.forEach((org) => {
        if (org.mention_text) organizations.add(org.mention_text);
        else if (org.agency_name) organizations.add(org.agency_name);
      });
    });
    return {
      totalMatches: filteredMatches.length,
      geographies: geographies.size,
      populations: populations.size,
      organizations: organizations.size,
    };
  }, [filteredMatches]);

  const geographyData = useMemo(() => {
    return tallyCounts(
      filteredMatches.flatMap((match) => (match.geographies || []).map((geo) => geo.geography))
    );
  }, [filteredMatches]);
  const visibleGeographyData = useMemo(
    () => geographyData.slice(0, geographyRowsVisible),
    [geographyData, geographyRowsVisible]
  );
  const canLoadMoreGeographies = geographyRowsVisible < geographyData.length;
  const populationData = useMemo(() => {
    return tallyCounts(
      filteredMatches.flatMap((match) => (match.populations || []).map((pop) => pop.population))
    );
  }, [filteredMatches]);
  const visiblePopulationData = useMemo(
    () => populationData.slice(0, populationRowsVisible),
    [populationData, populationRowsVisible]
  );
  const canLoadMorePopulations = populationRowsVisible < populationData.length;

  const keyStats = useMemo(() => {
    const rows = new Map<
      string,
      { stat: string; confidence?: ConfidenceLevel | null; scopes: Set<string> }
    >();
    filteredMatches.forEach((match) => {
      const scope = match.scope_tag || "unknown";
      (match.key_stats || []).forEach((stat) => {
        const key = stat.stat.trim().toLowerCase();
        if (!key) return;
        const existing = rows.get(key);
        if (!existing) {
          rows.set(key, {
            stat: stat.stat,
            confidence: stat.confidence,
            scopes: new Set([scope]),
          });
          return;
        }
        existing.scopes.add(scope);
        if (existing.confidence && stat.confidence && existing.confidence !== stat.confidence) {
          existing.confidence = "mixed";
        } else if (!existing.confidence) {
          existing.confidence = stat.confidence;
        }
      });
    });
    return Array.from(rows.values()).map((row) => ({
      stat: row.stat,
      confidence: row.confidence,
      scopes: Array.from(row.scopes).sort(),
    }));
  }, [filteredMatches]);

  const organizationRows = useMemo(() => {
    const rows = new Map<
      string,
      { name: string; role: string; confidence?: ConfidenceLevel | null; scopes: Set<string> }
    >();
    filteredMatches.forEach((match) => {
      const scope = match.scope_tag || "unknown";
      (match.organization_mentions || []).forEach((org) => {
        const name = org.mention_text || org.agency_name || "Unknown organization";
        const role = org.mention_role || "mention";
        const key = `${name.toLowerCase()}::${role.toLowerCase()}`;
        const existing = rows.get(key);
        if (!existing) {
          rows.set(key, { name, role, confidence: org.confidence, scopes: new Set([scope]) });
          return;
        }
        existing.scopes.add(scope);
        if (existing.confidence && org.confidence && existing.confidence !== org.confidence) {
          existing.confidence = "mixed";
        } else if (!existing.confidence) {
          existing.confidence = org.confidence;
        }
      });
    });
    return Array.from(rows.values()).map((row) => ({
      name: row.name,
      role: row.role,
      confidence: row.confidence,
      scopes: Array.from(row.scopes).sort(),
    }));
  }, [filteredMatches]);

  const summaryLabel = selectionSummary(selection);

  if (isLoading) {
    return (
      <div className={cn("mx-auto flex max-w-3xl flex-col gap-4 px-6 py-8 sm:px-10 sm:py-12", className)}>
        <header>
          <Badge variant="outline">Win Impact</Badge>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground">Win Impact</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">Loading win impact data...</p>
        </header>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={cn("mx-auto flex max-w-3xl flex-col gap-4 px-6 py-8 sm:px-10 sm:py-12", className)}>
        <header>
          <Badge variant="outline">Win Impact</Badge>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground">Win Impact</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">{loadError}</p>
        </header>
      </div>
    );
  }

  if (filteredMatches.length === 0) {
    return (
      <div className={cn("mx-auto flex max-w-3xl flex-col gap-4 px-6 py-8 sm:px-10 sm:py-12", className)}>
        <header>
          <Badge variant="outline">Win Impact</Badge>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground">Win Impact</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            No win impact data is available for this selection yet.
          </p>
        </header>
      </div>
    );
  }

  return (
    <div className={cn("mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8 sm:px-10 sm:py-12", className)}>
      <header className="space-y-3">
        <Badge variant="outline">Win Impact</Badge>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Win Impact</h1>
          <p className="mt-2 text-sm text-muted-foreground">{summaryLabel.label}</p>
          <p className="mt-1 text-sm text-muted-foreground">{summaryLabel.detail}</p>
        </div>
        <p className="text-base leading-7 text-muted-foreground">
          Snapshot of where matched wins are landing, who they serve, and the organizations cited in press coverage.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Matched releases" value={summary.totalMatches} />
        <SummaryCard label="Geographies covered" value={summary.geographies} />
        <SummaryCard label="Populations referenced" value={summary.populations} />
        <SummaryCard label="Organizations mentioned" value={summary.organizations} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <ImpactChartCard
          title="Geographic Reach"
          description="Where matched wins are landing by region or locality."
          data={visibleGeographyData}
          config={DEFAULT_CHART_CONFIG}
          chartHeight={Math.max(240, visibleGeographyData.length * 28)}
          yAxisWidth={180}
          footer={
            canLoadMoreGeographies ? (
              <LoadMoreFooter
                label="Load more geographies"
                onClick={() => setGeographyRowsVisible((count) => count + 10)}
              />
            ) : null
          }
        />
        <ImpactChartCard
          title="Populations Reached"
          description="Populations emphasized in the matched press releases."
          data={visiblePopulationData}
          config={POPULATION_CHART_CONFIG}
          chartHeight={Math.max(240, visiblePopulationData.length * 28)}
          yAxisWidth={180}
          footer={
            canLoadMorePopulations ? (
              <LoadMoreFooter
                label="Load more populations"
                onClick={() => setPopulationRowsVisible((count) => count + 10)}
              />
            ) : null
          }
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <DataTable
          title="Key Stats"
          description="Top quantitative signals extracted from matched coverage."
          headers={["Stat", "Scope", "Confidence"]}
          rows={keyStats.map((stat) => [
            stat.stat,
            <ScopeChips key={`${stat.stat}-scope`} scopes={stat.scopes} />,
            <Badge key={`${stat.stat}-confidence`} variant={confidenceVariant(stat.confidence)}>
              {confidenceLabel(stat.confidence)}
            </Badge>,
          ])}
        />
        <DataTable
          title="Organizations Mentioned"
          description="Agencies and partners referenced in press releases."
          headers={["Organization", "Role", "Scope", "Confidence"]}
          rows={organizationRows.map((org) => [
            org.name,
            <Badge key={`${org.name}-role`} variant="secondary">
              {org.role}
            </Badge>,
            <ScopeChips key={`${org.name}-scope`} scopes={org.scopes} />,
            <Badge key={`${org.name}-confidence`} variant={confidenceVariant(org.confidence)}>
              {confidenceLabel(org.confidence)}
            </Badge>,
          ])}
        />
      </section>
    </div>
  );
}
