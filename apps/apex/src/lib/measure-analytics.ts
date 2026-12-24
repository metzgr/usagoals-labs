// Read-only, render-time derivation over the plan API response for the
// Dashboard tab. The original extraction is preserved: every parsed type
// keeps the verbatim extracted string (ParsedValue.raw, ParsedPeriod.raw);
// numerics are derived annotations used only to place chart marks and sort
// periods. Uncertain parses stay qualitative (numeric: null) and display
// verbatim — never charted from a guessed number.
import type {
  Goal,
  Measure,
  MeasurementInstance,
  Objective,
  StrategicPlanElement,
} from "@/api/client";
import { buildGoalHierarchy, parentForGoal } from "./goal-hierarchy";

export type PeriodType = "program_year" | "fiscal_year" | "calendar_year" | "unknown";

export type ValueUnit = "percent" | "currency" | "count" | "other";

export interface ParsedValue {
  /** Verbatim extracted string: "50.0%", "TBD", "<0.5% of budget authority". */
  raw: string;
  /** Derived chart position; null when the string is not dominated by one number. */
  numeric: number | null;
  unit: ValueUnit;
}

export interface ParsedPeriod {
  /** Verbatim extracted string: "PY 2026", "FY26-FY30", "2021". */
  raw: string;
  /** Sortable start year (2026 for "FY26-FY30"); null if unparseable. */
  year: number | null;
  /** 2030 for "FY26-FY30"; equals year for single periods. */
  endYear: number | null;
  periodType: PeriodType;
  /** Display label — verbatim when the raw string already carries a prefix. */
  label: string;
}

export type MeasurePointKind = "baseline" | "target" | "actual";

export interface MeasurePoint {
  kind: MeasurePointKind;
  value: ParsedValue;
  /** null: undated values exist in the data (a baseline with no year). */
  period: ParsedPeriod | null;
  /** The plan's own word for the instance ("Baseline"). */
  agencyLabel?: string;
  instanceId?: number;
}

/** Data-richness ladder: trajectory (≥2 numeric dated points on distinct
 * periods) > single-value (≥1 numeric point) > named-only (no numeric data —
 * possibly qualitative target text, possibly just a name). */
export type MeasureTier = "trajectory" | "single-value" | "named-only";

export type MeasureKind = "metric" | "milestone";

export interface NormalizedMeasure {
  measure: Measure;
  /** Top-level goal used to organize dashboard folders. This may differ from
   * `goal` when an attached child Goal directly owns the measure. */
  groupGoal?: Goal;
  goal?: Goal;
  objective?: Objective;
  element?: StrategicPlanElement;
  /**
   * Evidence-bearing parent element for a measure owned by an attached Goal.
   * This is organizational inheritance context, not the measure's direct
   * structural owner (which remains `goal`).
   */
  ownershipParentElement?: StrategicPlanElement;
  /** All points, sorted by (year, baseline<actual<target); undated last. */
  points: MeasurePoint[];
  /** Dated + numeric subset (chartable). */
  numericPoints: MeasurePoint[];
  tier: MeasureTier;
  kind: MeasureKind;
  /** indicator_type is NULL for most plans — the kind is often inferred. */
  kindSource: "explicit" | "inferred";
  yearRange: { min: number; max: number } | null;
}

export interface GoalMeasureSummary {
  goalId: number;
  total: number;
  byTier: Record<MeasureTier, number>;
  byKind: Record<MeasureKind, number>;
  withTargets: number;
}

export interface PlanMeasureSummary {
  total: number;
  byTier: Record<MeasureTier, number>;
  byKind: Record<MeasureKind, number>;
  /** Measures with at least one quantified (numeric) target point. */
  withQuantifiedTargets: number;
  pctWithTargets: number;
  /** The plan's measurement horizon across all dated points. */
  yearRange: { min: number; max: number } | null;
  unitDistribution: Record<string, number>;
}

export interface ModulePartition {
  trajectories: NormalizedMeasure[];
  commitments: NormalizedMeasure[];
  milestones: NormalizedMeasure[];
  inventory: NormalizedMeasure[];
}

export interface PlanMeasureAnalytics {
  measures: NormalizedMeasure[];
  byGoalId: Map<number, GoalMeasureSummary>;
  summary: PlanMeasureSummary;
  partition: ModulePartition;
  hasMeasures: boolean;
}

// ---------------------------------------------------------------------------
// Value parsing
// ---------------------------------------------------------------------------

// Symbols that qualify rather than change a number: comparators, approximation,
// explicit sign. Stripped before the "one number dominates" test.
const QUALIFIER_CHARS = /[<>≤≥~+]/g;

// Magnitude words that scale rather than qualify a number ("23.5 million").
const MAGNITUDE_SUFFIXES: Record<string, number> = {
  thousand: 1e3,
  k: 1e3,
  million: 1e6,
  m: 1e6,
  billion: 1e9,
  bn: 1e9,
  b: 1e9,
  trillion: 1e12,
};

/**
 * Parse an extracted value string. `numeric` is set only when the string is
 * dominated by a single number ("50.0%", "$9,250", "<0.5%", "+2",
 * "23.5 million") — mixed text ("Level 3", "3/year", "within 2% of the
 * spending plan", compound "FY26: 75%; FY27: 85%") stays qualitative so a
 * bad parse can never chart.
 */
export function parseMeasureValue(
  raw: string | null | undefined,
  unitHint?: string | null
): ParsedValue | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  let hasPercent = trimmed.includes("%");
  const hasCurrency = trimmed.includes("$");
  let stripped = trimmed
    .replace(QUALIFIER_CHARS, "")
    .replace(/[$%]/g, "")
    .replace(/,/g, "")
    .trim();
  // A spelled-out percent is still a complete numeric value ("90 percent"),
  // but only accept it when it is the entire suffix. Prose that happens to
  // contain percentages remains qualitative and cannot create chart points.
  const percentWordMatch = stripped.match(/^(-?\d+(?:\.\d+)?)\s+percent$/i);
  if (percentWordMatch) {
    hasPercent = true;
    stripped = percentWordMatch[1];
  }
  // Fold a trailing magnitude word into the number so "23.5 million"
  // charts at 23,500,000 (correct even alongside plain "900000" points).
  let magnitude = 1;
  const magnitudeMatch = stripped.match(/^(-?\d+(?:\.\d+)?)\s*([a-z]+)$/i);
  if (magnitudeMatch && MAGNITUDE_SUFFIXES[magnitudeMatch[2].toLowerCase()]) {
    magnitude = MAGNITUDE_SUFFIXES[magnitudeMatch[2].toLowerCase()];
    stripped = magnitudeMatch[1];
  }
  const numeric = /^-?\d+(\.\d+)?$/.test(stripped) ? Number(stripped) * magnitude : null;

  const hint = (unitHint || "").toLowerCase();
  const unit: ValueUnit =
    hasPercent || /percent|%/.test(hint)
      ? "percent"
      : hasCurrency || /dollar|\$|budget/.test(hint)
        ? "currency"
        : numeric !== null
          ? "count"
          : "other";

  return { raw: trimmed, numeric, unit };
}

// ---------------------------------------------------------------------------
// Period parsing
// ---------------------------------------------------------------------------

const PERIOD_TYPE_BY_PREFIX: Record<string, PeriodType> = {
  fy: "fiscal_year",
  py: "program_year",
  cy: "calendar_year",
};

const PREFIX_BY_PERIOD_TYPE: Record<string, string> = {
  fiscal_year: "FY",
  program_year: "PY",
  calendar_year: "CY",
};

function expandYear(digits: string): number {
  const value = Number(digits);
  return digits.length === 2 ? 2000 + value : value;
}

function normalizePeriodType(value?: string | null): PeriodType | null {
  const normalized = value?.trim().toLowerCase();
  return normalized === "fiscal_year" ||
    normalized === "program_year" ||
    normalized === "calendar_year"
    ? normalized
    : null;
}

/**
 * Parse an extracted period label: "2021", "FY26", "PY 2026", "FY2027",
 * "FY26-FY30", "FY26-30". Ranges sort by start year and keep endYear.
 * An explicit period_type hint (stored on the instance) wins over the prefix.
 */
export function parsePeriodLabel(
  raw: string | null | undefined,
  periodTypeHint?: string | null
): ParsedPeriod | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const hintType = normalizePeriodType(periodTypeHint);
  const match = trimmed.match(
    /^(fy|py|cy)?\s*(\d{2,4})(?:\s*[-–]\s*(?:fy|py|cy)?\s*(\d{2,4}))?$/i
  );

  if (!match) {
    // Unparseable ("TBD", prose) — preserved verbatim, never sorted by year.
    return {
      raw: trimmed,
      year: null,
      endYear: null,
      periodType: hintType ?? "unknown",
      label: trimmed,
    };
  }

  const prefixType = match[1] ? PERIOD_TYPE_BY_PREFIX[match[1].toLowerCase()] : null;
  const periodType = hintType ?? prefixType ?? "unknown";
  const year = expandYear(match[2]);
  const endYear = match[3] ? expandYear(match[3]) : year;

  // Keep the plan's own label verbatim when it carries a prefix; otherwise
  // add the period-type prefix so "2026" reads "FY 2026" (mirrors the
  // Narrative's periodLabel helper).
  const prefix = PREFIX_BY_PERIOD_TYPE[periodType] ?? "";
  const label = match[1] || !prefix ? trimmed : `${prefix} ${trimmed}`;

  return { raw: trimmed, year, endYear, periodType, label };
}

// ---------------------------------------------------------------------------
// Point extraction
// ---------------------------------------------------------------------------

const KIND_ORDER: Record<MeasurePointKind, number> = {
  baseline: 0,
  actual: 1,
  target: 2,
};

function pointsFromValueSet(
  source: Pick<
    MeasurementInstance,
    | "baseline_value"
    | "baseline_year"
    | "target_value"
    | "target_year"
    | "actual_value"
    | "actual_year"
  >,
  measure: Measure,
  agencyLabel?: string,
  instanceId?: number
): MeasurePoint[] {
  const entries: Array<[MeasurePointKind, string | undefined, string | undefined]> = [
    ["baseline", source.baseline_value, source.baseline_year],
    ["target", source.target_value, source.target_year],
    ["actual", source.actual_value, source.actual_year],
  ];
  const points: MeasurePoint[] = [];
  for (const [kind, rawValue, rawYear] of entries) {
    const value = parseMeasureValue(rawValue, measure.unit);
    if (!value) continue;
    points.push({
      kind,
      value,
      period: parsePeriodLabel(rawYear, (source as MeasurementInstance).period_type),
      agencyLabel,
      instanceId,
    });
  }
  return points;
}

/**
 * All value points for a measure, sorted chronologically (undated last).
 * Reads measurement_instances; falls back to the measure-level value fields
 * only when the measure has no instances (the API derives those fields from
 * instances, so using both would double-count).
 */
export function measurePoints(measure: Measure): MeasurePoint[] {
  const instances = measure.measurement_instances || [];
  const points =
    instances.length > 0
      ? instances.flatMap((instance) =>
          pointsFromValueSet(instance, measure, instance.agency_label, instance.id)
        )
      : pointsFromValueSet(measure, measure, measure.agency_label);

  return points.sort((a, b) => {
    const yearA = a.period?.year ?? Number.POSITIVE_INFINITY;
    const yearB = b.period?.year ?? Number.POSITIVE_INFINITY;
    if (yearA !== yearB) return yearA - yearB;
    return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  });
}

/** A trend line needs at least two distinct dated numeric observations.
 * Qualitative/composite source cells remain visible in lists but never make a
 * measure chartable by themselves. */
export function hasChartableMeasureTrend(measure: Measure): boolean {
  const years = new Set(
    measurePoints(measure)
      .filter(
        (point) => point.value.numeric !== null && point.period?.year != null
      )
      .map((point) => point.period!.year)
  );
  return years.size >= 2;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

export function classifyMeasure(
  measure: Measure,
  points: MeasurePoint[]
): { tier: MeasureTier; kind: MeasureKind; kindSource: "explicit" | "inferred" } {
  const numericDated = points.filter(
    (point) => point.value.numeric !== null && point.period?.year != null
  );
  const distinctYears = new Set(numericDated.map((point) => point.period!.year));
  const hasNumeric = points.some((point) => point.value.numeric !== null);

  const tier: MeasureTier =
    distinctYears.size >= 2 ? "trajectory" : hasNumeric ? "single-value" : "named-only";

  const explicitType = (measure.indicator_type || "").trim().toLowerCase();
  if (explicitType === "milestone") {
    return { tier, kind: "milestone", kindSource: "explicit" };
  }
  // "indicator" is a legacy synonym for metric (see displayIndicatorType).
  if (explicitType === "metric" || explicitType === "indicator") {
    return { tier, kind: "metric", kindSource: "explicit" };
  }
  return { tier, kind: hasNumeric ? "metric" : "milestone", kindSource: "inferred" };
}

// ---------------------------------------------------------------------------
// Collection (traversal mirrors the Narrative's rollup helpers —
// see PlanProfile.tsx measureRowsForGoal/measureRowsForObjective)
// ---------------------------------------------------------------------------

export interface MeasureContext {
  groupGoal?: Goal;
  goal?: Goal;
  objective?: Objective;
  element?: StrategicPlanElement;
  ownershipParentElement?: StrategicPlanElement;
}

export function normalizeMeasure(
  measure: Measure,
  context: MeasureContext = {}
): NormalizedMeasure {
  const points = measurePoints(measure);
  const { tier, kind, kindSource } = classifyMeasure(measure, points);
  const numericPoints = points.filter(
    (point) => point.value.numeric !== null && point.period?.year != null
  );
  const years = points
    .flatMap((point) =>
      point.period?.year != null
        ? [point.period.year, point.period.endYear ?? point.period.year]
        : []
    );
  return {
    measure,
    ...context,
    points,
    numericPoints,
    tier,
    kind,
    kindSource,
    yearRange:
      years.length > 0 ? { min: Math.min(...years), max: Math.max(...years) } : null,
  };
}

/**
 * Every unique measure in the plan with its owning goal/objective/element
 * context. Measures attach at several levels (goals, objectives, objective-
 * and goal-level plan elements, one level of element nesting, and
 * document-level elements); deduped plan-wide by id, first context wins.
 */
export function collectPlanMeasures(
  goals: Goal[],
  documentElements: StrategicPlanElement[]
): NormalizedMeasure[] {
  const seen = new Set<number>();
  const collected: NormalizedMeasure[] = [];

  const add = (measure: Measure, context: MeasureContext) => {
    if (seen.has(measure.id)) return;
    seen.add(measure.id);
    collected.push(normalizeMeasure(measure, context));
  };

  // Build all structural indexes before collecting so a flat API response is
  // order-independent: an attached Goal may appear before the root Goal that
  // contains its parent performance-goal element.
  const hierarchy = buildGoalHierarchy(goals);

  // Elements carry goal_id/objective_id back-links; resolve them so an
  // element-attached measure keeps its owning objective (goal.plan_elements
  // includes objective-level elements, and losing that link would empty the
  // coverage rollups for element-homed plans like Treasury).
  const goalsById = hierarchy.goalsById;
  const objectivesById = hierarchy.objectivesById;

  const addElementMeasures = (element: StrategicPlanElement, context: MeasureContext) => {
    const resolve = (el: StrategicPlanElement): MeasureContext => ({
      goal: context.goal ?? (el.goal_id ? goalsById.get(el.goal_id) : undefined),
      objective:
        context.objective ?? (el.objective_id ? objectivesById.get(el.objective_id) : undefined),
    });
    for (const measure of element.measures || []) add(measure, { ...resolve(element), element });
    for (const child of element.children || []) {
      for (const measure of child.measures || []) add(measure, { ...resolve(child), element: child });
    }
  };

  for (const goal of goals) {
    for (const measure of goal.measures || []) {
      const parent = parentForGoal(hierarchy, goal);
      const ownershipParentElement = parent?.type === "element" ? parent.element : undefined;
      const objective =
        (parent?.type === "element" || parent?.type === "objective"
          ? parent.objective
          : undefined) ??
        (measure.objective_id ? objectivesById.get(measure.objective_id) : undefined);
      const groupGoal = objective?.goal_id
        ? goalsById.get(objective.goal_id)
        : ownershipParentElement?.goal_id
          ? goalsById.get(ownershipParentElement.goal_id)
          : goal;
      add(measure, { groupGoal, goal, objective, ownershipParentElement });
    }
    for (const element of goal.plan_elements || []) {
      addElementMeasures(element, { goal });
    }
    for (const objective of goal.objectives || []) {
      for (const measure of objective.measures || []) add(measure, { goal, objective });
      for (const element of objective.plan_elements || []) {
        addElementMeasures(element, { goal, objective });
      }
    }
  }

  for (const element of documentElements) {
    addElementMeasures(element, {});
  }

  return collected;
}

// ---------------------------------------------------------------------------
// Module partition (each measure appears in exactly one dashboard module)
// ---------------------------------------------------------------------------

/**
 * Assign each measure to exactly one dashboard module:
 * - trajectories: multi-year numeric data (chartable small multiples)
 * - commitments: metrics with a single quantified value (table)
 * - milestones: declared milestones, plus untyped measures whose only
 *   "values" are qualitative target text ("Implemented", "Operational")
 * - inventory: named-only measures with nothing to sequence or chart
 */
export function partitionForModules(measures: NormalizedMeasure[]): ModulePartition {
  const partition: ModulePartition = {
    trajectories: [],
    commitments: [],
    milestones: [],
    inventory: [],
  };
  for (const entry of measures) {
    if (entry.tier === "trajectory") {
      partition.trajectories.push(entry);
    } else if (entry.tier === "single-value" && entry.kind === "metric") {
      partition.commitments.push(entry);
    } else if (
      entry.kind === "milestone" &&
      (entry.kindSource === "explicit" || entry.points.length > 0)
    ) {
      partition.milestones.push(entry);
    } else {
      partition.inventory.push(entry);
    }
  }
  return partition;
}

// ---------------------------------------------------------------------------
// Rollups
// ---------------------------------------------------------------------------

function emptyTierCounts(): Record<MeasureTier, number> {
  return { trajectory: 0, "single-value": 0, "named-only": 0 };
}

function emptyKindCounts(): Record<MeasureKind, number> {
  return { metric: 0, milestone: 0 };
}

function hasQuantifiedTarget(entry: NormalizedMeasure): boolean {
  return entry.points.some(
    (point) => point.kind === "target" && point.value.numeric !== null
  );
}

export function buildPlanMeasureAnalytics(
  goals: Goal[],
  documentElements: StrategicPlanElement[]
): PlanMeasureAnalytics {
  const measures = collectPlanMeasures(goals, documentElements);

  const byGoalId = new Map<number, GoalMeasureSummary>();
  const summary: PlanMeasureSummary = {
    total: measures.length,
    byTier: emptyTierCounts(),
    byKind: emptyKindCounts(),
    withQuantifiedTargets: 0,
    pctWithTargets: 0,
    yearRange: null,
    unitDistribution: {},
  };

  let minYear = Number.POSITIVE_INFINITY;
  let maxYear = Number.NEGATIVE_INFINITY;

  for (const entry of measures) {
    summary.byTier[entry.tier] += 1;
    summary.byKind[entry.kind] += 1;
    const quantified = hasQuantifiedTarget(entry);
    if (quantified) summary.withQuantifiedTargets += 1;
    if (entry.yearRange) {
      minYear = Math.min(minYear, entry.yearRange.min);
      maxYear = Math.max(maxYear, entry.yearRange.max);
    }
    const firstNumeric = entry.points.find((point) => point.value.numeric !== null);
    if (firstNumeric) {
      summary.unitDistribution[firstNumeric.value.unit] =
        (summary.unitDistribution[firstNumeric.value.unit] || 0) + 1;
    }

    if (entry.goal) {
      let goalSummary = byGoalId.get(entry.goal.id);
      if (!goalSummary) {
        goalSummary = {
          goalId: entry.goal.id,
          total: 0,
          byTier: emptyTierCounts(),
          byKind: emptyKindCounts(),
          withTargets: 0,
        };
        byGoalId.set(entry.goal.id, goalSummary);
      }
      goalSummary.total += 1;
      goalSummary.byTier[entry.tier] += 1;
      goalSummary.byKind[entry.kind] += 1;
      if (quantified) goalSummary.withTargets += 1;
    }
  }

  summary.pctWithTargets =
    summary.total > 0 ? Math.round((summary.withQuantifiedTargets / summary.total) * 100) : 0;
  summary.yearRange =
    Number.isFinite(minYear) && Number.isFinite(maxYear)
      ? { min: minYear, max: maxYear }
      : null;

  return {
    measures,
    byGoalId,
    summary,
    partition: partitionForModules(measures),
    hasMeasures: measures.length > 0,
  };
}
