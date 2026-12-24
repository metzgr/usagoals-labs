import { useEffect, useMemo, useState, type ReactNode } from "react";

import type { Goal, Measure } from "@/api/client";
import {
  partitionForModules,
  type NormalizedMeasure,
  type PlanMeasureAnalytics,
} from "@/lib/measure-analytics";
import { buildStakeholderNetwork, hasOwnershipChart } from "@/lib/stakeholder-network";
import { HeadlineBand } from "./HeadlineBand";
import { MeasureDetailSheet } from "./MeasureDetailSheet";
import { TrajectoriesSection, type MeasuresDetail } from "./TrajectoriesSection";
import { matchesQuery, type SelectMeasure } from "./shared";

/** A strategy-tree selection scoped down to the measures it relates to. */
export interface DashboardScope {
  label: string;
  measureIds: ReadonlySet<number>;
}

// The plan performance brief: a stack of full-width modules that each render
// only when the plan carries the data they need. Data-rich plans (multi-year
// target trajectories) get the full brief; named-only plans get a shorter,
// still-honest one. Everything shown is as extracted — no on-track judgments
// exist until actuals arrive from performance reports.
//
// Interaction model: clicking a measure opens the right-hand detail drawer
// (never a direct jump into the Narrative); the strategy tree and the filter
// controls in the header scope via the shared selection.
export function PlanDashboard({
  analytics,
  query,
  measureNoun,
  scope,
  onGoToNarrative,
  onFilterStakeholder,
  onGoToGoalNarrative,
  renderMeasureTrend,
  layout,
  onLayoutChange,
  selectedMeasureId,
  onSelectedMeasureIdChange,
}: {
  analytics: PlanMeasureAnalytics;
  query: string;
  measureNoun: string;
  scope: DashboardScope | null;
  onGoToNarrative: SelectMeasure;
  onFilterStakeholder?: (orgKey: string) => void;
  onGoToGoalNarrative?: (goal: Goal) => void;
  /** Renders the narrative's trend card (chart + dated values) for the
   * "More detail" measure rows. */
  renderMeasureTrend?: (measure: Measure) => ReactNode;
  layout?: "list" | "cards";
  onLayoutChange?: (layout: "list" | "cards") => void;
  selectedMeasureId?: number | null;
  onSelectedMeasureIdChange?: (measureId: number | null) => void;
}) {
  const [localDetail, setLocalDetail] = useState<NormalizedMeasure | null>(null);
  // Local values preserve the standalone component API; PlanProfile supplies
  // controlled URL-backed values.
  const [localMeasuresDetail, setLocalMeasuresDetail] = useState<MeasuresDetail>("more");
  const selectionControlled = selectedMeasureId !== undefined;
  const layoutControlled = layout !== undefined;
  const detail = selectionControlled
    ? analytics.measures.find((entry) => entry.measure.id === selectedMeasureId) ?? null
    : localDetail;
  const measuresDetail: MeasuresDetail = layoutControlled
    ? layout === "cards"
      ? "less"
      : "more"
    : localMeasuresDetail;
  const selectDetail = (entry: NormalizedMeasure | null) => {
    if (selectionControlled) onSelectedMeasureIdChange?.(entry?.measure.id ?? null);
    else setLocalDetail(entry);
  };
  const setMeasuresDetail = (next: MeasuresDetail) => {
    if (layoutControlled) onLayoutChange?.(next === "less" ? "cards" : "list");
    else setLocalMeasuresDetail(next);
  };
  useEffect(() => {
    if (selectionControlled && selectedMeasureId != null && !detail) {
      onSelectedMeasureIdChange?.(null);
    }
  }, [detail, onSelectedMeasureIdChange, selectedMeasureId, selectionControlled]);

  const normalizedQuery = query.trim();
  const isSearching = normalizedQuery.length > 0;
  const isNarrowed = isSearching || scope !== null;

  // The measure set on screen — the whole plan, or the current filter's
  // slice. The stat band and network follow it so they update with filtering.
  const activeMeasures = useMemo(() => {
    if (!isNarrowed) return analytics.measures;
    return analytics.measures.filter(
      (entry: NormalizedMeasure) =>
        (!scope || scope.measureIds.has(entry.measure.id)) &&
        matchesQuery(entry, normalizedQuery)
    );
  }, [analytics, isNarrowed, scope, normalizedQuery]);

  const partition = useMemo(
    () => (isNarrowed ? partitionForModules(activeMeasures) : analytics.partition),
    [analytics, isNarrowed, activeMeasures]
  );

  const matchCount =
    partition.trajectories.length +
    partition.commitments.length +
    partition.milestones.length +
    partition.inventory.length;

  // Layout stability: whether the band shows the ownership panel is decided by
  // the PLAN-wide network, so filtering never flips the band's shape — the
  // panel itself re-renders from the filtered slice.
  const planNetwork = useMemo(() => buildStakeholderNetwork(analytics.measures), [analytics]);
  const network = useMemo(
    () => (isNarrowed ? buildStakeholderNetwork(activeMeasures) : planNetwork),
    [isNarrowed, activeMeasures, planNetwork]
  );
  // Ownership is still meaningful when every measure has exactly one owner,
  // so co-ownership links are optional. This is common in plans such as DOL's.
  const showOwnership = hasOwnershipChart(planNetwork);

  const openDetail: SelectMeasure = (entry) => selectDetail(entry);

  return (
    <div className="flex w-full flex-col gap-8 px-6 py-6 sm:px-10">
      {matchCount === 0 && isNarrowed ? (
        <section className="rounded-lg border border-dashed p-6">
          <p className="text-sm font-medium text-foreground">0 results</p>
        </section>
      ) : (
        <>
          <HeadlineBand
            measures={activeMeasures}
            measureNoun={measureNoun}
            network={network}
            showOwnership={showOwnership}
            onSelectStakeholder={onFilterStakeholder}
          />
          <TrajectoriesSection
            // Every measure flows through the objective folders, including
            // declared milestones. The partition remains useful for summary
            // counts, but must not hide or reorder the folder inventory.
            entries={activeMeasures}
            onSelect={openDetail}
            detail={measuresDetail}
            onDetailChange={setMeasuresDetail}
            onGoToGoalNarrative={onGoToGoalNarrative}
          />
        </>
      )}
      <MeasureDetailSheet
        entry={detail}
        measureNoun={measureNoun}
        renderMeasureTrend={renderMeasureTrend}
        onOpenChange={(open) => {
          if (!open) selectDetail(null);
        }}
        onGoToNarrative={(entry) => {
          // The controlled parent clears the URL detail atomically as part of
          // narrative navigation. Standalone use still owns its local sheet.
          if (!selectionControlled) setLocalDetail(null);
          onGoToNarrative(entry);
        }}
      />
    </div>
  );
}
