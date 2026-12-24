import { useEffect, useMemo, useState } from "react";

import {
  type Goal,
  getPressReleaseSources,
  getPressReleaseWins,
  type PressReleaseWinItem,
} from "@/api/client";
import { StatTile } from "@/components/plan-dashboard/HeadlineBand";
import { type FilterComboOption } from "@/components/plan-dashboard/FilterCombobox";
import { resolveSourceKey } from "@/components/press-releases/WinsPanel";
import { TooltipProvider } from "@/components/ui/tooltip";

import { MentionsCard } from "./MentionsCard";
import { WinsByGoal } from "./WinsByGoal";
import { canonicalizeGeography } from "./mentions-data";
import {
  buildWinsPriorityOptions,
  deriveVisibleWins,
  summarizeVisibleWins,
} from "./wins-view-data";

export interface WinsFilters {
  element: string | null;
  geography: string | null;
  population: string | null;
}

export interface WinsFilterOptions {
  element: FilterComboOption[];
  geography: FilterComboOption[];
  population: FilterComboOption[];
}

/**
 * Wins 2 — the measures-tab template rewired for wins, built up
 * module by module. Step one: the headline band tells the extraction
 * story — how many wins we pulled from how many press releases.
 */
export function WinsDashboard({
  agencyName,
  agencyAbbreviation,
  goals,
  objectiveTotal,
  filters,
  query = "",
  onFilterOptions,
  onFiltersChange,
  mentionsView,
  onMentionsViewChange,
  selectedWinId,
  onSelectedWinIdChange,
}: {
  agencyName?: string | null;
  agencyAbbreviation?: string | null;
  /** Plan hierarchy used to keep priority filters in strategy-tree order. */
  goals: Goal[];
  /** Total objectives in the plan, for the coverage stat's denominator. */
  objectiveTotal: number;
  /** Applied from the sticky toolbar's combobox row. */
  filters: WinsFilters;
  /** Free-text search from the sticky toolbar's search box. */
  query?: string;
  /** Reports the option lists up once wins load, for the toolbar row. */
  onFilterOptions?: (options: WinsFilterOptions) => void;
  /** Lets charts apply the same controlled filters as the sticky toolbar. */
  onFiltersChange?: (filters: WinsFilters) => void;
  mentionsView?: "geographies" | "populations";
  onMentionsViewChange?: (view: "geographies" | "populations") => void;
  selectedWinId?: number | null;
  onSelectedWinIdChange?: (winId: number | null) => void;
}) {
  const [wins, setWins] = useState<PressReleaseWinItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { element: elementFilter, geography: geographyFilter, population: populationFilter } = filters;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const sources = await getPressReleaseSources();
        if (cancelled) return;
        const sourceKey =
          resolveSourceKey(agencyName || "", sources) ||
          resolveSourceKey(agencyAbbreviation || "", sources);
        if (!sourceKey) {
          setWins([]);
          return;
        }
        const response = await getPressReleaseWins({ source: sourceKey });
        if (cancelled) return;
        setWins(response.wins);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [agencyName, agencyAbbreviation]);

  // Filter options are built from the full wins set so an applied filter
  // never hides its own dropdown entries.
  const elementOptions = useMemo<FilterComboOption[]>(() => {
    return buildWinsPriorityOptions(goals, wins);
  }, [goals, wins]);

  const geographyOptions = useMemo<FilterComboOption[]>(() => {
    const names = new Set<string>();
    for (const win of wins) {
      for (const item of win.geographies ?? []) {
        names.add(canonicalizeGeography(item.geography));
      }
    }
    return [...names].sort().map((name) => ({ key: name, label: name }));
  }, [wins]);

  const populationOptions = useMemo<FilterComboOption[]>(() => {
    const names = new Set<string>();
    for (const win of wins) {
      for (const item of win.populations ?? []) {
        names.add(item.population.trim());
      }
    }
    return [...names].sort().map((name) => ({ key: name, label: name }));
  }, [wins]);

  useEffect(() => {
    onFilterOptions?.({
      element: elementOptions,
      geography: geographyOptions,
      population: populationOptions,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementOptions, geographyOptions, populationOptions]);

  const normalizedQuery = query.trim().toLowerCase();

  // One user-facing win per title within an objective. The API retains every
  // underlying element-level alignment, and filtering happens first so an
  // element filter can still select its matching record as the representative.
  const visibleWins = useMemo(
    () =>
      deriveVisibleWins(wins, {
        query: normalizedQuery,
        element: elementFilter,
        geography: geographyFilter,
        population: populationFilter,
      }),
    [wins, normalizedQuery, elementFilter, geographyFilter, populationFilter]
  );

  const summary = useMemo(
    () => summarizeVisibleWins(visibleWins, objectiveTotal),
    [visibleWins, objectiveTotal]
  );

  const isNarrowed =
    normalizedQuery.length > 0 ||
    Boolean(elementFilter || geographyFilter || populationFilter);

  return (
    <div className="flex w-full flex-col gap-4 px-6 py-6 sm:px-10">
      <TooltipProvider delayDuration={150}>
        <section
          aria-label="Wins extraction summary"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          <StatTile
            label="Wins"
            value={loading ? "–" : String(summary.wins)}
            description="Distinct win titles shown across this plan's objectives."
          />
          <StatTile
            label="Press releases"
            value={loading ? "–" : String(summary.pressReleases)}
            description="Distinct source press releases represented by wins in the current view."
          />
          {summary.coveragePercent !== null ? (
            <StatTile
              label="Strategy Coverage"
              value={loading ? "–" : `${summary.coveragePercent}%`}
              description="Share of the plan's objectives represented by wins in the current view."
            />
          ) : null}
        </section>
        {!loading && visibleWins.length === 0 && isNarrowed ? (
          <section className="rounded-lg border border-dashed p-6">
            <p className="text-sm font-medium text-foreground">0 results</p>
          </section>
        ) : null}
        {!loading ? (
          <MentionsCard
            wins={visibleWins}
            view={mentionsView}
            onViewChange={onMentionsViewChange}
            onSelectGeography={(geography) =>
              onFiltersChange?.({ ...filters, geography })
            }
            onSelectPopulation={(population) =>
              onFiltersChange?.({ ...filters, population })
            }
          />
        ) : null}
        {!loading ? (
          <WinsByGoal
            wins={visibleWins}
            detailWins={wins}
            selectedWinId={selectedWinId}
            onSelectedWinIdChange={onSelectedWinIdChange}
          />
        ) : null}
      </TooltipProvider>
    </div>
  );
}
