import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LayoutGrid, ArrowLeft, BarChart3, BookOpen, ChevronDown, CircleCheck, Download, ListChecks, Search, X } from "lucide-react";
import { BubbleChart } from "@/components/bubble-chart";
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from "recharts";

import type {
  Document,
  EvaluationReview,
  Goal,
  Measure,
  Objective,
  PlanConnectionSourceType,
  PlanConnectionsResponse,
  PlanElementStakeholderRelation,
  SearchResult,
  Stakeholder,
  StrategicPlanElement,
} from "@/api/client";
import {
  documentConnectionsCsvUrl,
  getDocumentConnections,
  getPressReleaseSources,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CitationDialog } from "@/components/CitationDialog";
import {
  NarrativeParagraphs,
  TruncatedNarrative,
} from "@/components/narrative/TruncatedNarrative";
import { SearchExcerptList } from "@/components/search/SearchResults";
import { useCorpusSearch } from "@/components/search/use-corpus-search";
import { PlanDashboard, type DashboardScope } from "@/components/plan-dashboard";
import { PriorityMarkerIcon } from "@/components/plan-dashboard/shared";
import {
  connectionMatchesPriority,
  connectionMatchesSourceType,
  ConnectionsDashboard,
  type ConnectionPriorityScope,
} from "@/components/connections-dashboard/ConnectionsDashboard";
import {
  CBJ_CONNECTION_SOURCE_TYPE,
  CONNECTION_SOURCE_TYPES,
  CONNECTION_SOURCE_TYPE_LABELS,
  connectionSourceTypesForResponse,
} from "@/components/connections-dashboard/connection-source";
import {
  FilterCombobox,
  type FilterComboOption,
} from "@/components/plan-dashboard/FilterCombobox";
import {
  semanticElementText,
  StructuredElementList,
} from "@/components/plan-profile/RichProfileElements";
import { MeasureTrendCard } from "@/components/plan-profile/MeasureTrendCard";
import { ReviewDocumentHeader } from "@/components/review/ReviewDocumentHeader";
import { resolveSourceKey } from "@/components/press-releases/WinsPanel";
import {
  WinsDashboard,
  type WinsFilterOptions,
  type WinsFilters,
} from "@/components/wins-dashboard/WinsDashboard";
import { isTreasuryFederalOrganization } from "@/lib/federal-organizations";
import { cleanGoalNumber, goalTierLabel, pluralizeLabel } from "@/lib/goal-labels";
import {
  buildUrlDetailEntryState,
  buildUrlSearchNavigationTarget,
  isUrlDetailEntryState,
  parseOptionalStableSearchParam,
  parseSearchScalar,
  type SearchParamPatch,
  useUrlSearchState,
} from "@/lib/url-search-state";
import {
  attachedGoalsForElement,
  attachedGoalsForGoal,
  attachedGoalsForObjective,
  buildGoalHierarchy,
  descendantGoalIdsForElement,
  descendantGoalIdsForObjective,
  descendantGoalsForGoal,
  directGoalLikeChildrenForElement,
  directGoalLikeChildrenForObjective,
  directlyAttachedGoalsWithinObjective,
  parentForGoal,
  standardizedSubgoals,
  topLevelGoalForGoal,
  type GoalHierarchy,
} from "@/lib/goal-hierarchy";
import {
  buildPlanMeasureAnalytics,
  hasChartableMeasureTrend,
  measurePoints,
  type PlanMeasureAnalytics,
} from "@/lib/measure-analytics";
import { measuresAreCalledMeasures } from "@/lib/plan-jargon";
import {
  parsePlanProfileDetail,
  planProfileDetailParam,
} from "@/lib/plan-profile-url-state";
import {
  directRelationsForObjective,
  normalized,
  relationAbbreviation,
  relationKey,
  relationLabel,
  relationName,
} from "@/lib/stakeholder-relations";
import { nearestStakeholderKeys } from "@/lib/stakeholder-network";
import { cn } from "@/lib/utils";
import {
  PLAN_CONCEPTS_BY_KEY,
  PLAN_ELEMENT_SLOTS,
} from "@/config/planConcepts.generated";

// Standardized label from the meta-concept registry. metaLabel is plural
// ("Sub-objectives"); singularize lightly for inline use.
function metaLabelSingular(elementType: string): string | undefined {
  const meta = PLAN_CONCEPTS_BY_KEY[elementType]?.metaLabel;
  if (!meta) return undefined;
  return meta.replace(/ies$/, "y").replace(/s$/, "");
}

// "1 indicator" / "3 indicators" — count with a correctly-pluralized noun.
function countNoun(count: number, singular: string): string {
  return count === 1 ? singular : pluralizeLabel(singular);
}

type ObjectiveOutlineMetadataKind = "subgoals" | "strategies" | "indicators";

export function objectiveOutlineMetadataKinds({
  subgoalCount,
  strategyCount,
  indicatorCount,
}: {
  subgoalCount: number;
  strategyCount: number;
  indicatorCount: number;
}): ObjectiveOutlineMetadataKind[] {
  const selected = new Set<ObjectiveOutlineMetadataKind>();
  if (subgoalCount > 0) selected.add("subgoals");
  if (indicatorCount > 0) selected.add("indicators");
  if (selected.size < 2 && strategyCount > 0) selected.add("strategies");

  return (["subgoals", "strategies", "indicators"] as const).filter((kind) =>
    selected.has(kind)
  );
}


// Stat tiles are narrow: keep the plan's jargon when it fits, else distill
// to the label's meaning-carrying noun — "Recommended Policy Actions" →
// "Actions", the same noun the strategy tree counts with.
function statTileLabel(label: string, fallbackNoun: string): string {
  if (label.length <= 18) return label;
  const capitalized = fallbackNoun.charAt(0).toUpperCase() + fallbackNoun.slice(1);
  return pluralizeLabel(capitalized);
}

// The agency's own term for a sub-objective ("Strategy", "Action", ...),
// falling back to the standardized registry label.
function subObjectiveLabel(element: StrategicPlanElement): string {
  return element.agency_label || metaLabelSingular("sub_objective") || "Sub-objective";
}

// One-word noun for count labels, from the elements' own agency label:
// "Contributing Initiative" -> "initiative", "Strategy" -> "strategy".
// "Item" is a generic container word — "Action Item" counts as "actions",
// not "items", so the noun that carries meaning wins.
function subObjectiveNoun(elements: StrategicPlanElement[]): string {
  const label = elements[0] ? subObjectiveLabel(elements[0]) : "strategy";
  const words = label.split(" ").map((word) => word.toLowerCase());
  const last = words[words.length - 1];
  if ((last === "item" || last === "items") && words.length > 1) {
    return words[words.length - 2];
  }
  return last;
}

// A sequence is a display ordinal only when it's small — extraction uses
// large values (100+) as pure sort offsets ("Learning Agenda Question 100"
// is not a thing).
function displayOrdinal(element: StrategicPlanElement): string | null {
  if (element.number) return element.number;
  // Sequence 0 is a storage position, not a display ordinal.
  if (element.sequence != null && element.sequence > 0 && element.sequence < 100) {
    return String(element.sequence);
  }
  return null;
}

// "Strategy 1.2" / "Strategy 3" when the element is numbered or sequenced,
// plain "Strategy" when not.
function subObjectiveRefLabel(element: StrategicPlanElement): string {
  return [subObjectiveLabel(element), displayOrdinal(element)].filter(Boolean).join(" ");
}

// Sub-objectives in document order, grouped by the higher-order `category`
// header they sit under in the source plan (null category = one unnamed group).
function groupByCategory(
  elements: StrategicPlanElement[]
): { category: string | null; elements: StrategicPlanElement[] }[] {
  const groups: { category: string | null; elements: StrategicPlanElement[] }[] = [];
  for (const element of elements) {
    const category = element.category || null;
    const last = groups[groups.length - 1];
    if (last && last.category === category) {
      last.elements.push(element);
    } else {
      groups.push({ category, elements: [element] });
    }
  }
  return groups;
}

// Group heading for a set of sub-objectives: prefer the agency's own plural
// term (most common agency_label), else the registry's standardized label.
function subObjectiveGroupLabel(elements: StrategicPlanElement[]): string {
  const counts = new Map<string, number>();
  for (const element of elements) {
    if (element.agency_label) {
      counts.set(element.agency_label, (counts.get(element.agency_label) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return pluralizeLabel(top);
  }
  return PLAN_CONCEPTS_BY_KEY["sub_objective"]?.metaLabel || "Sub-objectives";
}

type TreasuryContentTab = "dashboard" | "text" | "connections" | "wins";

// Partner/beneficiary filters were dropped — too uncommon across plans;
// every plan gets the organization filter.
type FilterRole = "support";

type FilterOption = {
  key: string;
  label: string;
  shortLabel: string;
  count: number;
};

type TreasuryFilters = Record<FilterRole, string>;

const FILTER_ROLES: FilterRole[] = ["support"];

const TREASURY_CONTENT_TABS: Array<{ value: TreasuryContentTab; label: string }> = [
  { value: "text", label: "Narrative" },
  { value: "dashboard", label: "Measures" },
  { value: "connections", label: "Connections" },
  { value: "wins", label: "Wins" },
];

export function planProfileTabsFor({
  hasDashboard,
  connectionRunId,
  hasWins,
}: {
  hasDashboard: boolean;
  connectionRunId: number | null | undefined;
  hasWins: boolean;
}) {
  return TREASURY_CONTENT_TABS.filter((tab) => {
    if (tab.value === "dashboard") return hasDashboard;
    if (tab.value === "connections") return connectionRunId != null;
    if (tab.value === "wins") return hasWins;
    return true;
  });
}

export function effectivePlanProfileTab({
  activeTab,
  hasDashboard,
  connectionRunId,
  hasWins,
}: {
  activeTab: TreasuryContentTab;
  hasDashboard: boolean;
  connectionRunId: number | null | undefined;
  hasWins: boolean;
}): TreasuryContentTab {
  if (activeTab === "dashboard" && !hasDashboard) return "text";
  if (activeTab === "connections" && connectionRunId == null) return "text";
  if (activeTab === "wins" && !hasWins) return "text";
  return activeTab;
}

const EMPTY_TREASURY_FILTERS: TreasuryFilters = {
  support: "",
};

const FILTER_CONFIG: Record<FilterRole, { label: string; triggerLabel: string; emptyLabel: string }> = {
  support: {
    label: "Organization",
    triggerLabel: "By organization",
    emptyLabel: "No organizations",
  },
};

type GoalData = {
  goal: Goal;
  filteredObjectives: Objective[];
  includeGoal: boolean;
};

type MeasureRow = {
  measure: Measure;
  // Set when a lower-tier goal owns the measure directly.
  goal?: Goal;
  // Absent for goal-level measures (e.g. a goal Outcome's indicators).
  objective?: Objective;
  element?: StrategicPlanElement;
};

function isAgencyPriorityGoal(goal: Goal | undefined): boolean {
  return (
    goal?.goal_kind?.trim().toLowerCase() === "agency_priority_goal" ||
    goal?.alias?.trim().toLowerCase() === "agency priority goal"
  );
}

function goalDisplayLabel(goal: Goal | undefined) {
  if (isAgencyPriorityGoal(goal)) return "Agency Priority Goal";
  if (goal?.alias) return goal.alias;
  return goalTierLabel(goal);
}

function goalDisplayNumber(goal: Goal | undefined): string {
  const number = cleanGoalNumber(goal?.number);
  return isAgencyPriorityGoal(goal)
    ? number.replace(/^apg\s*/i, "").trim()
    : number;
}

function goalDisplayReference(goal: Goal | undefined): string {
  return `${goalDisplayLabel(goal)} ${goalDisplayNumber(goal)}`.trim();
}

function selectionForMeasureRow(
  row: MeasureRow,
  fallbackGoal?: Goal,
  fallbackObjective?: Objective
): ArticleSelection {
  return {
    type: "measure",
    goal: row.goal || fallbackGoal,
    objective: row.goal ? undefined : fallbackObjective || row.objective,
    measure: row.measure,
    element: row.goal ? undefined : row.element,
  };
}

export type ArticleSelection =
  | { type: "plan" }
  | { type: "goal"; goal: Goal }
  | { type: "objective"; goal: Goal; objective: Objective }
  | { type: "strategy"; goal: Goal; objective: Objective; element: StrategicPlanElement }
  // goal is absent for document-level elements (e.g. a plan-pinned subgoal).
  | { type: "element"; goal?: Goal; objective?: Objective; element: StrategicPlanElement }
  | { type: "measure"; goal?: Goal; objective?: Objective; measure: Measure; element?: StrategicPlanElement }
  | { type: "org"; org: OrgEntry };

type ArticleNavigationOptions = {
  tab?: TreasuryContentTab;
  clearSearch?: boolean;
  searchPatch?: SearchParamPatch;
};

// One organization's plan-wide footprint: every relation that names it, the
// deduped element refs those relations touch, its document-level roster row
// (per-plan contribution), and its place in the org hierarchy.
type OrgElementRef = {
  refKey: string;
  kind: string;
  title: string;
  goal?: Goal;
  role?: string;
  /** The plan's own word for the relationship ("Assigned Agency"). */
  agencyLabel?: string;
  /** Verbatim source context/qualifier for the assignment. */
  evidence?: string;
  page?: number | null;
  documentId?: number;
  selection: ArticleSelection;
};

type OrgEntry = {
  key: string;
  displayName: string;
  fullName?: string;
  abbreviation?: string;
  stakeholder?: Stakeholder;
  relations: PlanElementStakeholderRelation[];
  refs: OrgElementRef[];
  rosterRelation?: PlanElementStakeholderRelation;
  parentKey?: string;
  childKeys: string[];
};

function connectedPlanContentCount(entries: OrgEntry[]): number {
  return new Set(
    entries.flatMap((entry) =>
      entry.refs.map((ref) => {
        const selection = ref.selection;
        if (selection.type === "strategy" || selection.type === "element") {
          return `e${selection.element.id}`;
        }
        if (selection.type === "objective") return `o${selection.objective.id}`;
        if (selection.type === "goal") return `g${selection.goal.id}`;
        return ref.refKey;
      })
    )
  ).size;
}

type SourceReference = {
  page?: number | null;
  label: string;
};

// A title that is just the description's opening (a truncation artifact from
// extraction) adds nothing — treat it like a title echo and show the
// description alone.
function titleEchoesDescription(element: StrategicPlanElement): boolean {
  const title = normalized(element.title).replace(/\s+/g, " ");
  const description = normalized(element.description).replace(/\s+/g, " ");
  if (!title || !description) return false;
  return description.startsWith(title) || title === description;
}

function firstParagraph(text?: string | null): string {
  return (text || "").split(/\n\n+/)[0] ?? "";
}


// A goal's subtitle is rendered only when it adds something the title
// doesn't already say (some extractions store a title fragment there).
function goalSubtitle(goal: Goal) {
  const subtitle = goal.subtitle?.trim();
  if (!subtitle) return null;
  const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (norm(goal.title).includes(norm(subtitle))) return null;
  return subtitle;
}

// Surfaces the non-destructive enrichment review state: "drift" where
// re-extraction disagreed with a human-verified record, "new" for an
// unverified record the extractor added.
function ReviewFlagBadge({ flag }: { flag?: string }) {
  if (flag === "drift") {
    return (
      <Badge variant="outline" className="border-amber-500 text-amber-600">
        Needs review · drift
      </Badge>
    );
  }
  if (flag === "new") {
    return (
      <Badge variant="outline" className="border-sky-500 text-sky-600">
        New · unverified
      </Badge>
    );
  }
  if (flag === "needs_review") {
    return (
      <Badge variant="outline" className="border-rose-500 text-rose-600">
        Needs review · QA
      </Badge>
    );
  }
  return null;
}

function elementTitle(element: StrategicPlanElement) {
  return element.title || element.description || element.text_value || element.agency_label || "Untitled element";
}

function elementBody(element: StrategicPlanElement) {
  return element.description || element.text_value || element.title || "";
}

function elementTypeLabel(element: StrategicPlanElement) {
  // Prefer the agency's own wording, then the standardized registry label,
  // then a humanized fallback for any not-yet-registered concept.
  return (
    element.agency_label ||
    metaLabelSingular(element.element_type) ||
    element.element_type.replace(/_/g, " ")
  );
}

function elementDisplayLabel(element: StrategicPlanElement) {
  const label = elementTypeLabel(element);
  const ordinal = displayOrdinal(element);
  // Skip the ordinal when the agency label already carries it ("Text Box 3").
  if (!ordinal || label.endsWith(` ${ordinal}`)) return label;
  return `${label} ${ordinal}`;
}

function sourceReferenceForSelection(selection: ArticleSelection, document: Document): SourceReference {
  if (selection.type === "plan") {
    return {
      page: 1,
      label: "Plan source",
    };
  }
  if (selection.type === "goal") {
    return {
      page: selection.goal.description_source_page || selection.goal.source_page,
      label: goalDisplayReference(selection.goal),
    };
  }
  if (selection.type === "objective") {
    return {
      page: selection.objective.source_page,
      label: `Objective ${selection.objective.number || ""}`.trim(),
    };
  }
  if (selection.type === "strategy") {
    return {
      page: selection.element.source_page,
      label: subObjectiveRefLabel(selection.element),
    };
  }
  if (selection.type === "element") {
    return {
      page: selection.element.source_page,
      label: elementDisplayLabel(selection.element),
    };
  }
  if (selection.type === "org") {
    return {
      page:
        selection.org.rosterRelation?.source_page ||
        selection.org.relations[0]?.source_page ||
        undefined,
      label: selection.org.displayName,
    };
  }
  return {
    page: selection.measure.source_page,
    label: measuresAreCalledMeasures([selection.measure]) ? "Measure" : "Indicator",
  };
}

function isProfilePlanElement(element: StrategicPlanElement): boolean {
  // Deprecated policy_alignment rows represent the retired analytic layer.
  // Literal source-authored Alignment sections are neutral narrative_section
  // records and remain visible.
  return element.element_type !== "policy_alignment";
}

function profilePlanElements(elements?: StrategicPlanElement[]) {
  return (elements || []).filter(isProfilePlanElement);
}

function profileElementChildren(element: StrategicPlanElement) {
  return profilePlanElements(element.children);
}

function profileElementTree(elements?: StrategicPlanElement[]): StrategicPlanElement[] {
  return profilePlanElements(elements).map((element) => ({
    ...element,
    children: profileElementTree(element.children),
  }));
}

function profileGoalsForMeasureAnalytics(goals: Goal[]): Goal[] {
  return goals.map((goal) => ({
    ...goal,
    plan_elements: profileElementTree(goal.plan_elements),
    objectives: goal.objectives.map((objective) => ({
      ...objective,
      plan_elements: profileElementTree(objective.plan_elements),
    })),
  }));
}

function objectivePlanElements(objective: Objective, type?: string) {
  return profilePlanElements(objective.plan_elements).filter(
    (element) => !type || element.element_type === type
  );
}

function goalPlanElements(goal: Goal, type?: string) {
  return profilePlanElements(goal.plan_elements).filter(
    (element) => !element.objective_id && (!type || element.element_type === type)
  );
}

function strategyElements(objective: Objective) {
  return objectivePlanElements(objective, "sub_objective");
}

function subGoalElements(objective: Objective) {
  return objectivePlanElements(objective, "subgoal");
}

// Group heading for a set of sub-goals: prefer the agency's own plural term
// (most common agency_label, e.g. "Performance Goals"), else the registry label.
// Group heading for a set of elements: the plural of their most common
// agency label, else the registry meta label, else the fallback.
function elementGroupLabel(elements: StrategicPlanElement[], slotKey: string, fallback: string): string {
  const counts = new Map<string, number>();
  for (const element of elements) {
    if (element.agency_label) {
      counts.set(element.agency_label, (counts.get(element.agency_label) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return pluralizeLabel(top);
  }
  return PLAN_CONCEPTS_BY_KEY[slotKey]?.metaLabel || fallback;
}

function subGoalGroupLabel(elements: StrategicPlanElement[]): string {
  const counts = new Map<string, number>();
  for (const element of elements) {
    if (element.agency_label) {
      counts.set(element.agency_label, (counts.get(element.agency_label) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return pluralizeLabel(top);
  }
  return PLAN_CONCEPTS_BY_KEY["subgoal"]?.metaLabel || "Sub-goals";
}

function objectiveStatement(objective: Objective) {
  return objectivePlanElements(objective, "objective_statement")[0];
}

function desiredOutcomes(objective: Objective) {
  return objectivePlanElements(objective, "desired_outcome");
}

function whyStatement(objective: Objective) {
  return objectivePlanElements(objective, "why_statement")[0];
}

function stakeholderRelationsForObjective(objective: Objective) {
  const elementRelations = objectivePlanElements(objective).flatMap((element) => element.stakeholder_relations || []);
  return [...directRelationsForObjective(objective), ...elementRelations];
}

function supportRelationsForObjective(objective: Objective) {
  return stakeholderRelationsForObjective(objective).filter((relation) => relation.role === "support");
}

function filterRelationsForObjective(objective: Objective, role: FilterRole, goal?: Goal) {
  // The office filter covers offices in either supporting or lead roles —
  // some plans (Treasury) name supporting offices, others (DOL) assign each
  // performance goal a lead office, and others (GSA) name a lead office per
  // GOAL, which applies to all of the goal's objectives.
  const pool = [
    ...stakeholderRelationsForObjective(objective),
    ...((goal?.stakeholder_relations as PlanElementStakeholderRelation[] | undefined) || []),
  ];
  return pool.filter((relation) =>
    role === "support"
      ? relation.role === "support" || relation.role === "lead"
      : relation.role === role
  );
}

function roleRelationsForObjective(objective: Objective, role: string) {
  return directRelationsForObjective(objective).filter((relation) => relation.role === role);
}

function uniqueRelations(relations: PlanElementStakeholderRelation[]) {
  const seen = new Set<string>();
  return relations.filter((relation) => {
    const key = `${relation.role || ""}:${relationKey(relation)}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Build the plan-wide org index: walk every relation (goal, objective,
// element, document roster) and collect each org's footprint. Reused by the
// plan-page pill cloud, org deep-link resolution, and OrgArticle.
function buildOrgIndex(
  goals: Goal[],
  documentElements: StrategicPlanElement[],
  documentRelations: PlanElementStakeholderRelation[]
): Map<string, OrgEntry> {
  const index = new Map<string, OrgEntry>();

  const entryFor = (relation: PlanElementStakeholderRelation): OrgEntry | null => {
    const key = relationKey(relation);
    if (!key) return null;
    let entry = index.get(key);
    if (!entry) {
      entry = {
        key,
        displayName: relationName(relation),
        fullName: relation.stakeholder?.name,
        abbreviation: relationAbbreviation(relation) || undefined,
        stakeholder: relation.stakeholder,
        relations: [],
        refs: [],
        childKeys: [],
      };
      index.set(key, entry);
    }
    if (!entry.stakeholder && relation.stakeholder) {
      entry.stakeholder = relation.stakeholder;
      entry.fullName = relation.stakeholder.name;
    }
    entry.relations.push(relation);
    return entry;
  };

  const addRef = (
    relation: PlanElementStakeholderRelation,
    ref: Omit<OrgElementRef, "role" | "agencyLabel" | "page" | "documentId">
  ) => {
    const entry = entryFor(relation);
    if (!entry) return;
    if (entry.refs.some((existing) => existing.refKey === ref.refKey)) return;
    entry.refs.push({
      ...ref,
      role: relation.role || undefined,
      agencyLabel: relation.agency_label || undefined,
      evidence: relation.evidence_text || undefined,
      page: relation.source_page,
      documentId: relation.document_id,
    });
  };

  for (const goal of goals) {
    const goalKind = `${goalTierLabel(goal)} ${cleanGoalNumber(goal.number)}`.trim();
    for (const relation of (goal.stakeholder_relations as PlanElementStakeholderRelation[] | undefined) || []) {
      // Relations carrying an objective FK surface through the objective walk
      // below — counting them here too would double-count (Treasury stores
      // every objective relation on the goal as well).
      if (relation.objective_id) continue;
      addRef(relation, {
        refKey: `goal-${goal.id}`,
        kind: goalKind,
        title: goal.title,
        goal,
        selection: { type: "goal", goal },
      });
    }
    for (const element of goalPlanElements(goal)) {
      for (const relation of element.stakeholder_relations || []) {
        addRef(relation, {
          refKey: `element-${element.id}`,
          kind: element.element_type === "sub_objective" ? subObjectiveRefLabel(element) : elementDisplayLabel(element),
          title: elementTitle(element),
          goal,
          selection: { type: "element", goal, element },
        });
      }
    }
    for (const objective of goal.objectives) {
      for (const relation of directRelationsForObjective(objective)) {
        addRef(relation, {
          refKey: `objective-${objective.id}`,
          kind: `Objective ${objective.number || ""}`.trim(),
          title: objective.title,
          goal,
          selection: { type: "objective", goal, objective },
        });
      }
      for (const element of objectivePlanElements(objective)) {
        for (const relation of element.stakeholder_relations || []) {
          addRef(relation, {
            refKey: `element-${element.id}`,
            kind: element.element_type === "sub_objective" ? subObjectiveRefLabel(element) : elementDisplayLabel(element),
            title: elementTitle(element),
            goal,
            selection:
              element.element_type === "sub_objective"
                ? { type: "strategy", goal, objective, element }
                : { type: "element", goal, objective, element },
          });
        }
      }
    }
  }
  for (const element of profilePlanElements(documentElements)) {
    for (const relation of element.stakeholder_relations || []) {
      addRef(relation, {
        refKey: `element-${element.id}`,
        kind: elementDisplayLabel(element),
        title: elementTitle(element),
        selection: { type: "element", element },
      });
    }
  }
  for (const relation of documentRelations) {
    const entry = entryFor(relation);
    if (entry && !entry.rosterRelation) entry.rosterRelation = relation;
  }

  // Hierarchy: roster stakeholders declare children; synthesize entries for
  // children with no relations of their own so their pages still exist.
  for (const entry of [...index.values()]) {
    for (const child of entry.stakeholder?.children || []) {
      const pseudo = {
        stakeholder: child as Stakeholder,
        mention_text: child.name,
      } as PlanElementStakeholderRelation;
      const childKey = relationKey(pseudo);
      if (!childKey) continue;
      let childEntry = index.get(childKey);
      if (!childEntry) {
        childEntry = {
          key: childKey,
          displayName: relationName(pseudo),
          fullName: child.name,
          abbreviation: relationAbbreviation(pseudo) || undefined,
          stakeholder: child as Stakeholder,
          relations: [],
          refs: [],
          childKeys: [],
        };
        index.set(childKey, childEntry);
      }
      childEntry.parentKey = entry.key;
      if (!entry.childKeys.includes(childKey)) entry.childKeys.push(childKey);
    }
  }
  return index;
}

function buildOrgIndexFromReview(review: EvaluationReview): Map<string, OrgEntry> {
  return buildOrgIndex(
    review.llm_goals,
    review.document_elements ?? [],
    review.document_stakeholder_relations ?? []
  );
}

function objectiveMeasures(objective: Objective) {
  const seen = new Set<number>();
  const measures: Measure[] = [];

  for (const measure of objective.measures || []) {
    if (!seen.has(measure.id)) {
      seen.add(measure.id);
      measures.push(measure);
    }
  }

  for (const element of objectivePlanElements(objective)) {
    for (const measure of element.measures || []) {
      if (!seen.has(measure.id)) {
        seen.add(measure.id);
        measures.push(measure);
      }
    }
  }

  return measures;
}

function measureRowsForObjective(
  objective: Objective,
  hierarchy?: GoalHierarchy
): MeasureRow[] {
  const rows: MeasureRow[] = [];
  const seen = new Set<number>();

  for (const measure of objective.measures || []) {
    if (!seen.has(measure.id)) {
      seen.add(measure.id);
      rows.push({ measure, objective });
    }
  }

  for (const element of objectivePlanElements(objective)) {
    for (const measure of element.measures || []) {
      if (!seen.has(measure.id)) {
        seen.add(measure.id);
        rows.push({ measure, objective, element });
      }
    }
    // Nested plan elements can carry their own measures.
    for (const child of profileElementChildren(element)) {
      for (const measure of child.measures || []) {
        if (!seen.has(measure.id)) {
          seen.add(measure.id);
          rows.push({ measure, objective, element: child });
        }
      }
    }
  }

  if (hierarchy) {
    for (const attached of directlyAttachedGoalsWithinObjective(hierarchy, objective)) {
      for (const descendant of descendantGoalsForGoal(hierarchy, attached)) {
        for (const row of measureRowsForGoal(descendant)) {
          if (!seen.has(row.measure.id)) {
            seen.add(row.measure.id);
            rows.push({ ...row, goal: row.goal || descendant });
          }
        }
      }
    }
  }

  return rows;
}

function measureRowsForStrategy(
  objective: Objective,
  element: StrategicPlanElement,
  hierarchy?: GoalHierarchy
): MeasureRow[] {
  const seen = new Set<number>();
  const rows: MeasureRow[] = [];
  for (const measure of element.measures || []) {
    if (!seen.has(measure.id)) {
      seen.add(measure.id);
      rows.push({ measure, objective, element });
    }
  }
  if (hierarchy) {
    for (const goalId of descendantGoalIdsForElement(hierarchy, element)) {
      const attached = hierarchy.goalsById.get(goalId);
      if (!attached) continue;
      for (const row of measureRowsForGoal(attached)) {
        if (!seen.has(row.measure.id)) {
          seen.add(row.measure.id);
          rows.push({ ...row, goal: row.goal || attached });
        }
      }
    }
  }
  return rows;
}

function measureRowsForSubGoal(
  objective: Objective,
  subGoal: StrategicPlanElement,
  hierarchy?: GoalHierarchy
): MeasureRow[] {
  const rows: MeasureRow[] = [
    ...(subGoal.measures || []),
    ...profileElementChildren(subGoal).flatMap((child) => child.measures || []),
  ].map((measure) => ({ measure, objective, element: subGoal }));
  const seen = new Set(rows.map((row) => row.measure.id));
  if (hierarchy) {
    for (const goalId of descendantGoalIdsForElement(hierarchy, subGoal)) {
      const attached = hierarchy.goalsById.get(goalId);
      if (!attached) continue;
      for (const row of measureRowsForGoal(attached)) {
        if (!seen.has(row.measure.id)) {
          seen.add(row.measure.id);
          rows.push({ ...row, goal: row.goal || attached });
        }
      }
    }
  }
  return rows;
}

function measureRowsForObjectives(objectives: Objective[], hierarchy?: GoalHierarchy) {
  return objectives.flatMap((objective) => measureRowsForObjective(objective, hierarchy));
}

// Measures homed on the goal's own elements (e.g. an OPM Outcome) — the
// goal-level analogue of an objective's indicator list.
function measureRowsForGoalElements(goal: Goal): MeasureRow[] {
  const rows: MeasureRow[] = [];
  for (const measure of goal.measures || []) rows.push({ measure, goal });
  for (const element of profilePlanElements(goal.plan_elements)) {
    for (const measure of [
      ...(element.measures || []),
      ...profileElementChildren(element).flatMap((child) => child.measures || []),
    ]) {
      rows.push({ measure, element });
    }
  }
  return rows;
}

function indicatorNoun(measures: Measure[]): string {
  return measuresAreCalledMeasures(measures) ? "measure" : "indicator";
}

function indicatorHeading(measures: Measure[]): string {
  const noun = measuresAreCalledMeasures(measures) ? "Measure" : "Indicator";
  return measures.length === 1 ? noun : `${noun}s`;
}

function measureRowsForGoal(goal: Goal, hierarchy?: GoalHierarchy): MeasureRow[] {
  const rows: MeasureRow[] = [];
  const seen = new Set<number>();
  for (const measure of goal.measures || []) {
    if (!seen.has(measure.id)) {
      seen.add(measure.id);
      rows.push({ measure, goal });
    }
  }
  // Goal-level elements can carry measures (e.g. an Outcome whose indicators
  // measure the whole goal).
  for (const element of profilePlanElements(goal.plan_elements)) {
    for (const measure of [...(element.measures || []), ...profileElementChildren(element).flatMap((child) => child.measures || [])]) {
      if (!seen.has(measure.id)) {
        seen.add(measure.id);
        rows.push({ measure, element });
      }
    }
  }
  for (const row of measureRowsForObjectives(goal.objectives)) {
    if (!seen.has(row.measure.id)) {
      seen.add(row.measure.id);
      rows.push(row);
    }
  }
  if (hierarchy) {
    for (const descendant of descendantGoalsForGoal(hierarchy, goal).slice(1)) {
      for (const row of measureRowsForGoal(descendant)) {
        if (!seen.has(row.measure.id)) {
          seen.add(row.measure.id);
          rows.push({ ...row, goal: row.goal || descendant });
        }
      }
    }
  }
  return rows;
}

function allElements(goals: Goal[]) {
  const seen = new Set<number>();
  const elements: StrategicPlanElement[] = [];
  for (const goal of goals) {
    for (const element of profilePlanElements(goal.plan_elements)) {
      if (!seen.has(element.id)) {
        seen.add(element.id);
        elements.push(element);
      }
    }
    for (const objective of goal.objectives) {
      for (const element of objectivePlanElements(objective)) {
        if (!seen.has(element.id)) {
          seen.add(element.id);
          elements.push(element);
        }
      }
    }
  }
  return elements;
}

export function flattenElementTree(
  roots: StrategicPlanElement[]
): StrategicPlanElement[] {
  const elements: StrategicPlanElement[] = [];
  const seen = new Set<number>();

  const visit = (element: StrategicPlanElement) => {
    if (!isProfilePlanElement(element) || seen.has(element.id)) return;
    seen.add(element.id);
    elements.push(element);
    for (const child of profileElementChildren(element)) visit(child);
  };

  for (const root of roots) visit(root);
  return elements;
}

export function buildPlanSummaryContent(
  goals: Goal[],
  documentElements: StrategicPlanElement[]
) {
  const planElements = flattenElementTree([
    ...allElements(goals),
    ...documentElements,
  ]);
  const subObjectives: StrategicPlanElement[] = [];
  const subGoals: StrategicPlanElement[] = [];
  const seenSubObjectives = new Set<number>();
  const seenSubGoals = new Set<number>();
  for (const element of planElements) {
    if (
      element.element_type === "sub_objective" &&
      !seenSubObjectives.has(element.id)
    ) {
      seenSubObjectives.add(element.id);
      subObjectives.push(element);
    }
    if (
      element.element_type === "subgoal" &&
      !seenSubGoals.has(element.id)
    ) {
      seenSubGoals.add(element.id);
      subGoals.push(element);
    }
  }

  const measures: Measure[] = [];
  const seenMeasures = new Set<number>();
  for (const measure of [
    ...goals.flatMap((goal) =>
      measureRowsForGoal(goal).map((row) => row.measure)
    ),
    ...planElements.flatMap((element) => element.measures || []),
  ]) {
    if (!seenMeasures.has(measure.id)) {
      seenMeasures.add(measure.id);
      measures.push(measure);
    }
  }

  return { measures, subObjectives, subGoals };
}

function hashToken(value?: string | number | null) {
  return encodeURIComponent(String(value ?? "").trim().toLowerCase().replace(/\s+/g, "-"));
}

function hashMatches(hash: string, prefix: string, values: Array<string | number | undefined | null>) {
  return values.some((value) => {
    if (value === undefined || value === null || value === "") return false;
    return hash === `${prefix}-${hashToken(value)}`;
  });
}

function selectionHash(selection: ArticleSelection) {
  if (selection.type === "plan") return "plan";
  if (selection.type === "goal") {
    return `goal-${hashToken(cleanGoalNumber(selection.goal.number) || selection.goal.id)}`;
  }
  if (selection.type === "objective") {
    return `objective-${hashToken(selection.objective.number || selection.objective.id)}`;
  }
  if (selection.type === "strategy") {
    return `strategy-${hashToken(selection.element.number || selection.element.id)}`;
  }
  if (selection.type === "element") {
    return `element-${hashToken(selection.element.id)}`;
  }
  if (selection.type === "org") {
    return `org-${hashToken(selection.org.key)}`;
  }
  return `indicator-${hashToken(selection.measure.id)}`;
}

export function selectionFromHash(
  goals: Goal[],
  documentElements: StrategicPlanElement[],
  orgIndex: Map<string, OrgEntry>,
  hash: string
): ArticleSelection | null {
  const articleHash = hash.replace(/^#/, "").trim().toLowerCase();
  if (!articleHash) return null;
  if (articleHash === "plan") return { type: "plan" };

  for (const entry of orgIndex.values()) {
    if (hashMatches(articleHash, "org", [entry.key])) {
      return { type: "org", org: entry };
    }
  }

  for (const element of flattenElementTree(documentElements)) {
    if (hashMatches(articleHash, "element", [element.id])) {
      return { type: "element", element };
    }
    if (
      element.element_type === "sub_objective" &&
      hashMatches(articleHash, "strategy", [element.id])
    ) {
      // A plan-wide strategy has no Goal/Objective owner, so it uses the
      // generic element article while still accepting search's strategy hash.
      return { type: "element", element };
    }
    for (const measure of element.measures || []) {
      if (
        hashMatches(articleHash, "indicator", [measure.id]) ||
        hashMatches(articleHash, "measure", [measure.id])
      ) {
        return { type: "measure", element, measure };
      }
    }
  }

  for (const goal of goals) {
    if (hashMatches(articleHash, "goal", [cleanGoalNumber(goal.number), goal.id])) {
      return { type: "goal", goal };
    }

    for (const measure of goal.measures || []) {
      if (
        hashMatches(articleHash, "indicator", [measure.id]) ||
        hashMatches(articleHash, "measure", [measure.id])
      ) {
        return { type: "measure", goal, measure };
      }
    }

    for (const element of goalPlanElements(goal)) {
      if (hashMatches(articleHash, "element", [element.id])) {
        return { type: "element", goal, element };
      }
    }

    for (const objective of goal.objectives) {
      if (hashMatches(articleHash, "objective", [objective.number, objective.id])) {
        return { type: "objective", goal, objective };
      }

      for (const element of objectivePlanElements(objective)) {
        if (
          element.element_type === "sub_objective" &&
          hashMatches(articleHash, "strategy", [element.number, element.id])
        ) {
          return { type: "strategy", goal, objective, element };
        }
        if (hashMatches(articleHash, "element", [element.id])) {
          return { type: "element", goal, objective, element };
        }
      }

      for (const row of measureRowsForObjective(objective)) {
        if (
          hashMatches(articleHash, "indicator", [row.measure.id]) ||
          hashMatches(articleHash, "measure", [row.measure.id])
        ) {
          return { type: "measure", goal, objective, measure: row.measure, element: row.element };
        }
      }
    }
  }

  return null;
}

export function isLegacyCbjPlanProfileView(value?: string | null): boolean {
  return value?.trim().toLowerCase() === "cbj";
}

export function legacyCbjPlanProfilePatch(
  value?: string | null
): SearchParamPatch | null {
  if (!isLegacyCbjPlanProfileView(value)) return null;
  return {
    view: "connections",
    tab: null,
    source: CBJ_CONNECTION_SOURCE_TYPE,
    detail: null,
  };
}

function parseTreasuryContentTab(value?: string | null): TreasuryContentTab | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "cbj") return "connections";
  if (
    normalized === "text" ||
    normalized === "dashboard" ||
    normalized === "connections" ||
    normalized === "wins"
  ) {
    return normalized;
  }
  if (normalized === "win" || normalized === "wins-2") return "wins";
  return null;
}

function tabFromSearchParams(params: URLSearchParams): TreasuryContentTab {
  return parseTreasuryContentTab(params.get("view") || params.get("tab")) || "text";
}

function normalizedIndicatorType(indicatorType?: string | null) {
  return (indicatorType || "").trim().toLowerCase();
}

function displayIndicatorType(indicatorType?: string | null) {
  const normalizedType = normalizedIndicatorType(indicatorType);
  if (!normalizedType) return "";
  const label = normalizedType === "indicator" ? "metric" : normalizedType.replace(/_/g, " ");
  return label.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function IndicatorGroups<T>({
  items,
  getMeasure,
  render,
}: {
  items: T[];
  getMeasure: (item: T) => Measure;
  render: (item: T) => ReactNode;
}) {
  // Milestones only exist where the plan itself declares them (Treasury's
  // section labels); untyped indicators count as metrics. One flowing list —
  // metrics first, the icons carry the distinction.
  const isMilestone = (item: T) =>
    (getMeasure(item).indicator_type || "").toLowerCase() === "milestone";
  const ordered = [
    ...items.filter((item) => !isMilestone(item)),
    ...items.filter(isMilestone),
  ];

  return (
    <ul className="space-y-2 pl-2 text-sm leading-6 text-foreground">
      {ordered.map((item, index) => {
        const Icon = isMilestone(item) ? CircleCheck : BarChart3;
        return (
          <li
            key={index}
            className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2 [&_button]:inline [&_button]:align-baseline"
          >
            <Icon className="mt-[5px] h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0">{render(item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

// One indicator line: just the name — per-period targets live on the
// indicator's own profile (MeasureTargets).
function IndicatorContent({
  measure,
  onOpen,
}: {
  measure: Measure;
  onOpen?: () => void;
}) {
  return (
    <span className="block">
      {onOpen ? (
        <button
          type="button"
          className="text-left decoration-1 underline-offset-4 hover:underline"
          onClick={onOpen}
        >
          {measure.name}
        </button>
      ) : (
        <span>{measure.name}</span>
      )}
    </span>
  );
}

// Per-period targets, charted when the values are numeric ("$9,250" / "50.0%"
// / "850,000"), with non-numeric entries (Baseline, TBD) listed alongside.
function MeasureTargets({ measure }: { measure: Measure }) {
  const points = measurePoints(measure).map((point) => ({
    label: point.period?.label || "Undated",
    raw: point.value.raw,
    value: point.value.numeric,
    // Recorded results (actuals + baseline) chart dark; targets chart gray.
    isTarget: point.kind === "target",
  }));
  if (points.length === 0) return null;

  const charted = points.filter((point) => point.value !== null);
  const uncharted = points.filter((point) => point.value === null);
  const hasBothKinds = charted.some((point) => point.isTarget) && charted.some((point) => !point.isTarget);

  return (
    <div className="flex flex-col gap-3">
      {charted.length >= 2 ? (
        <ChartContainer
          config={{ value: { label: "Value", color: "hsl(var(--foreground))" } } satisfies ChartConfig}
          className="h-44 w-full aspect-auto"
          role="img"
          aria-label={`Values: ${charted.map((p) => `${p.label} ${p.raw}`).join(", ")}`}
        >
          <BarChart accessibilityLayer data={charted} margin={{ top: 20, right: 4, bottom: 0, left: 4 }}>
            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
            <YAxis hide domain={[0, "auto"]} />
            <Bar dataKey="value" radius={0} isAnimationActive={false}>
              {charted.map((point, index) => (
                <Cell
                  key={index}
                  fill={point.isTarget ? "#d1d5db" : "hsl(var(--foreground))"}
                />
              ))}
              <LabelList dataKey="raw" position="top" offset={12} fontSize={15} fontWeight={400} className="fill-foreground" />
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : null}
      {charted.length >= 2 && hasBothKinds ? (
        <div className="flex items-center justify-center gap-4 text-xs font-medium text-foreground">
          <span className="inline-flex items-center gap-[5px]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-foreground" />
            Actual
          </span>
          <span className="inline-flex items-center gap-[5px]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#d1d5db]" />
            Target
          </span>
        </div>
      ) : null}
      {charted.length < 2 || uncharted.length > 0 ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {(charted.length < 2 ? points : uncharted).map((point, index) => (
            <span key={index} className="tabular-nums">
              <span className="text-muted-foreground">{point.label}: </span>
              <span className="font-medium text-foreground">{point.raw}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function textForGoalHeader(goal: Goal) {
  return [
    goal.number,
    goal.title,
    goal.description,
    ...goalPlanElements(goal).map(elementTitle),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function textForGoal(goal: Goal) {
  return [
    textForGoalHeader(goal),
    ...goal.objectives.flatMap((objective) => [
      objective.number,
      objective.title,
      objective.description,
      ...objectivePlanElements(objective).map(elementTitle),
      ...objectiveMeasures(objective).map((measure) => measure.name),
      ...supportRelationsForObjective(objective).map(relationLabel),
    ]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function textForObjective(objective: Objective) {
  return [
    objective.number,
    objective.title,
    objective.description,
    ...objectivePlanElements(objective).map(elementTitle),
    ...objectiveMeasures(objective).map((measure) => measure.name),
    ...supportRelationsForObjective(objective).map(relationLabel),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function objectiveMatchesQuery(objective: Objective, query: string) {
  if (!query) return true;
  return textForObjective(objective).includes(query);
}

function objectiveMatchesFilterRole(objective: Objective, role: FilterRole, key: string, goal?: Goal) {
  if (!key) return true;
  return filterRelationsForObjective(objective, role, goal).some((relation) => relationKey(relation) === key);
}

function objectiveMatchesFilters(
  objective: Objective,
  filters: TreasuryFilters,
  excludeRole?: FilterRole,
  goal?: Goal
) {
  return FILTER_ROLES.every((role) => {
    if (role === excludeRole) return true;
    return objectiveMatchesFilterRole(objective, role, filters[role], goal);
  });
}

function relationFilterOptions(goals: Goal[], role: FilterRole, filters: TreasuryFilters): FilterOption[] {
  const optionMap = new Map<string, FilterOption>();

  for (const goal of goals) {
    for (const objective of goal.objectives) {
      if (!objectiveMatchesFilters(objective, filters, role, goal)) continue;

      const objectiveOptionKeys = new Set<string>();
      for (const relation of filterRelationsForObjective(objective, role, goal)) {
        const key = relationKey(relation);
        if (!key) continue;
        if (!optionMap.has(key)) {
          optionMap.set(key, {
            key,
            label: relationLabel(relation),
            shortLabel: relationName(relation),
            count: 0,
          });
        }
        objectiveOptionKeys.add(key);
      }
      for (const key of objectiveOptionKeys) {
        const option = optionMap.get(key);
        if (option) option.count += 1;
      }
    }
  }

  return Array.from(optionMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.shortLabel.localeCompare(b.shortLabel);
  });
}

function formatObjectiveNumber(goal: Goal, objective: Objective, index: number) {
  const goalNumber = cleanGoalNumber(goal.number);
  const normalizedObjectiveNumber = (objective.number || String(index + 1)).trim();
  const objectiveSegments = normalizedObjectiveNumber.match(/\d+/g);

  if (objectiveSegments && objectiveSegments.length > 1) return objectiveSegments.join(".");
  if (goalNumber && objectiveSegments?.[0]) return `${goalNumber}.${objectiveSegments[0]}`;
  return normalizedObjectiveNumber || String(index + 1);
}

function fiscalPeriod(element: StrategicPlanElement) {
  if (!element.fiscal_period_start) return undefined;
  if (!element.fiscal_period_end || element.fiscal_period_end === element.fiscal_period_start) {
    return `FY ${element.fiscal_period_start}`;
  }
  return `FY ${element.fiscal_period_start}-${element.fiscal_period_end.slice(-2)}`;
}

// Clickable "p. N" pill that opens the source PDF at that page. Stops
// propagation so it can live inside clickable cards.
function SourcePagePill({
  documentId,
  page,
  highlightText,
  title,
}: {
  documentId?: number;
  page?: number | null;
  highlightText?: string | null;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!page || !documentId) return null;
  return (
    <>
      <button
        type="button"
        className="shrink-0"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Badge
          variant="secondary"
          className="shrink-0 whitespace-nowrap bg-muted leading-none transition-colors hover:bg-muted-foreground/20"
        >
          p. {page}
        </Badge>
      </button>
      <CitationDialog
        open={open}
        onOpenChange={setOpen}
        documentId={documentId}
        page={page}
        highlightText={highlightText || undefined}
        documentTitle={title}
      />
    </>
  );
}

function PageBadge({ page }: { page?: number | null }) {
  if (!page) return null;
  return (
    <Badge variant="secondary" className="shrink-0 whitespace-nowrap bg-muted leading-none hover:bg-muted">
      p. {page}
    </Badge>
  );
}

function ArticleHeaderTopRow({
  children,
  page,
}: {
  children: ReactNode;
  page?: number | null;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
      <PageBadge page={page} />
    </div>
  );
}

function ArticleHeaderMeta({ children }: { children: ReactNode }) {
  return <div className="mt-3 flex flex-wrap gap-2">{children}</div>;
}

// Role group heading: the agency's own ROLE jargon wins when relations carry
// it; otherwise our defaults. A label that just repeats the org's own name or
// acronym (indicator-table relations store the office there) is identity, not
// role jargon — ignored.
function roleGroupLabel(relations: PlanElementStakeholderRelation[], fallback: string): string {
  const counts = new Map<string, number>();
  for (const relation of relations) {
    const label = relation.agency_label?.trim();
    if (!label) continue;
    const identity = new Set(
      [relation.mention_text, relation.stakeholder?.abbreviation, relation.stakeholder?.name]
        .filter(Boolean)
        .map((value) => value!.trim().toLowerCase())
    );
    if (identity.has(label.toLowerCase())) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : fallback;
}

function RelationPill({
  relation,
  onOpen,
}: {
  relation: PlanElementStakeholderRelation;
  onOpen?: () => void;
}) {
  const stakeholder = relation.stakeholder;
  const abbreviation = relationAbbreviation(relation);
  const fullName =
    stakeholder?.name && stakeholder.name !== abbreviation ? stakeholder.name : null;
  const hasTooltip = Boolean(fullName || stakeholder?.description);
  const badge = (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full bg-background px-2 py-0 text-[11px] font-medium leading-5",
        // A hover cue only where there's a tooltip to reveal or a page to open.
        (hasTooltip || onOpen) && "transition-colors hover:border-muted-foreground/50"
      )}
    >
      {/* Long names ellipsize instead of wrapping the pill onto two lines. */}
      <span className="block max-w-[16rem] truncate">{relationName(relation)}</span>
    </Badge>
  );
  // Clickable pills navigate to the org's page; the tooltip stays on hover.
  const trigger = onOpen ? (
    <button type="button" className="inline-flex" onClick={onOpen}>
      {badge}
    </button>
  ) : (
    <span className="inline-flex cursor-default">{badge}</span>
  );
  if (!hasTooltip) {
    return trigger;
  }
  return (
    /* disableHoverableContent: the open tooltip floats over neighboring
       pills — without this, crossing it pins the OLD tooltip instead of
       switching to the pill under the cursor. */
    <Tooltip disableHoverableContent>
      {/* Badge doesn't forward refs, so give Radix a real element. */}
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent className="max-w-xs rounded border-none bg-foreground p-3 text-background">
        <p className="text-xs font-semibold">
          {fullName ? `${fullName}${abbreviation ? ` (${abbreviation})` : ""}` : abbreviation}
        </p>
        {stakeholder?.description ? (
          <p className="mt-1 text-[11px] font-normal leading-4 text-background/85">
            {stakeholder.description}
          </p>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

// Clamp a wrapping pill list to TWO measured rows, with the inline "N more…"
// toggle guaranteed to fit at the end of row two — variation in tag counts
// across groups can't unbalance the layout. Pills must carry [data-pill] and
// the toggle [data-more]. visibleCount === null is the measuring pass: render
// everything; the pre-paint effect clamps it before the user sees it.
function useTwoRowPillClamp(itemCount: number, expanded: boolean) {
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const listRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    setVisibleCount(null);
  }, [itemCount]);

  useLayoutEffect(() => {
    if (expanded || visibleCount !== null) return;
    const list = listRef.current;
    if (!list) return;
    const pills = Array.from(list.querySelectorAll<HTMLElement>("[data-pill]"));
    if (pills.length === 0) return;
    const rowTops: number[] = [];
    for (const pill of pills) {
      if (!rowTops.includes(pill.offsetTop)) rowTops.push(pill.offsetTop);
    }
    if (rowTops.length <= 2) {
      setVisibleCount(pills.length);
      return;
    }
    const gap = 6; // flex gap-1.5
    const button = list.querySelector<HTMLElement>("[data-more]");
    const buttonWidth = (button?.offsetWidth ?? 64) + gap;
    let count = pills.filter((pill) => pill.offsetTop < rowTops[2]).length;
    // Walk back until the toggle fits after the last row-two pill.
    while (count > 0) {
      const last = pills[count - 1];
      if (last.offsetTop < rowTops[1]) break;
      if (last.offsetLeft + last.offsetWidth + buttonWidth <= list.clientWidth) break;
      count -= 1;
    }
    setVisibleCount(count);
  }, [expanded, visibleCount, itemCount]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    let width = list.clientWidth;
    const observer = new ResizeObserver(() => {
      if (list.clientWidth !== width) {
        width = list.clientWidth;
        setVisibleCount(null);
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return { listRef, visibleCount };
}

function RelationInlineList({
  label,
  relations,
  showLabel = true,
  onOpenRelation,
}: {
  label: string;
  relations: PlanElementStakeholderRelation[];
  // Role sub-labels only earn their space when orgs fall into multiple
  // groups; a lone group reads fine under the plain Organizations header.
  showLabel?: boolean;
  onOpenRelation?: (relation: PlanElementStakeholderRelation) => void;
}) {
  const unique = uniqueRelations(relations);
  const [expanded, setExpanded] = useState(false);
  const { listRef, visibleCount } = useTwoRowPillClamp(unique.length, expanded);

  if (unique.length === 0) return null;
  const measuring = !expanded && visibleCount === null;
  const visible =
    expanded || measuring ? unique : unique.slice(0, visibleCount ?? unique.length);
  const hidden = unique.length - visible.length;
  const showToggle = expanded || measuring || hidden > 0;
  return (
    <div>
      {showLabel ? (
        <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">{label}</dt>
      ) : null}
      <dd
        ref={(node) => {
          listRef.current = node;
        }}
        className="relative mt-2 flex flex-wrap items-center gap-1.5"
      >
        <TooltipProvider delayDuration={150}>
          {visible.map((relation) => (
            <span
              key={`${relation.role || label}:${relationKey(relation)}`}
              data-pill
              className="inline-flex"
            >
              <RelationPill
                relation={relation}
                onOpen={onOpenRelation ? () => onOpenRelation(relation) : undefined}
              />
            </span>
          ))}
        </TooltipProvider>
        {showToggle ? (
          <button
            type="button"
            data-more
            className="whitespace-nowrap text-xs font-medium text-muted-foreground decoration-1 underline-offset-4 hover:underline"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Less" : `${measuring ? unique.length : hidden} more…`}
          </button>
        ) : null}
      </dd>
    </div>
  );
}

// Indicators default to the compact list; when any measure can chart, a
// header toggle (pinned to the opposite corner) switches to trend cards.
function IndicatorSection({
  title,
  hasCharts,
  list,
  charts,
}: {
  title: string;
  hasCharts: boolean;
  list: ReactNode;
  charts: ReactNode;
}) {
  const [view, setView] = useState<"list" | "charts">("list");
  return (
    <section className="border-t pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">{title}</h2>
        {hasCharts ? (
          <ToggleGroup
            type="single"
            size="sm"
            value={view}
            onValueChange={(value) => {
              if (value === "list" || value === "charts") setView(value);
            }}
            className="shrink-0"
          >
            <ToggleGroupItem value="list" aria-label="List view" className="h-7 px-2.5 text-xs hover:text-foreground">
              List
            </ToggleGroupItem>
            <ToggleGroupItem value="charts" aria-label="Charts view" className="h-7 px-2.5 text-xs hover:text-foreground">
              Charts
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null}
      </div>
      <div className="mt-3">{view === "charts" && hasCharts ? charts : list}</div>
    </section>
  );
}

function MeasureRowIndicatorSection({
  rows,
  goal,
  objective,
  onSelect,
}: {
  rows: MeasureRow[];
  goal?: Goal;
  objective?: Objective;
  onSelect: (selection: ArticleSelection) => void;
}) {
  if (rows.length === 0) return null;
  const chartRows = rows.filter((row) => hasChartableMeasureTrend(row.measure));
  const unchartedRows = rows.filter((row) => !hasChartableMeasureTrend(row.measure));
  const open = (row: MeasureRow) => onSelect(selectionForMeasureRow(row, goal, objective));
  const list = (items: MeasureRow[]) => (
    <IndicatorGroups
      items={items}
      getMeasure={(row) => row.measure}
      render={(row) => <IndicatorContent measure={row.measure} onOpen={() => open(row)} />}
    />
  );

  return (
    <IndicatorSection
      title={indicatorHeading(rows.map((row) => row.measure))}
      hasCharts={chartRows.length > 0}
      list={list(rows)}
      charts={
        <>
          <div className="flex flex-col gap-4">
            {chartRows.map((row) => (
              <MeasureTrendCard
                key={row.measure.id}
                measure={row.measure}
                onOpen={() => open(row)}
              />
            ))}
          </div>
          {unchartedRows.length > 0 ? <div className="mt-4">{list(unchartedRows)}</div> : null}
        </>
      }
    />
  );
}

function ArticleSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-6">
      <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function BulletList<T>({
  items,
  render,
}: {
  items: T[];
  render: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2 pl-2 text-sm leading-6 text-foreground">
      {items.map((item, index) => (
        <li
          key={index}
          className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2 [&_button]:inline [&_button]:align-baseline"
        >
          <span aria-hidden="true" className="mt-[0.62em] h-1.5 w-1.5 justify-self-center rounded-full bg-foreground" />
          <span className="min-w-0">{render(item)}</span>
        </li>
      ))}
    </ul>
  );
}

function ElementTitleLinkList({
  elements,
  onOpen,
}: {
  elements: StrategicPlanElement[];
  onOpen: (element: StrategicPlanElement) => void;
}) {
  return (
    <BulletList
      items={elements}
      render={(element) => (
        <button
          type="button"
          data-element-type={element.element_type}
          className="text-left font-normal decoration-1 underline-offset-4 hover:underline"
          onClick={() => onOpen(element)}
        >
          {elementTitle(element)}
        </button>
      )}
    />
  );
}

function narrativeSectionHeader(element: StrategicPlanElement): string {
  return (
    element.agency_label?.trim() ||
    element.source_heading?.trim() ||
    element.title?.trim() ||
    "Narrative"
  );
}

function orderedProfileChildren(
  section: StrategicPlanElement
): StrategicPlanElement[] {
  return profileElementChildren(section)
    .slice()
    .sort((left, right) => {
      if (left.sequence == null && right.sequence == null) return 0;
      if (left.sequence == null) return 1;
      if (right.sequence == null) return -1;
      return left.sequence - right.sequence || left.id - right.id;
    });
}

function narrativeSectionSnippet(text: string, limit = 450): string {
  if (text.length <= limit) return text;
  const preview = text.slice(0, limit);
  const sentenceEnd = Math.max(
    preview.lastIndexOf(". "),
    preview.lastIndexOf("! "),
    preview.lastIndexOf("? ")
  );
  const cutoff = sentenceEnd >= Math.floor(limit / 2) ? sentenceEnd + 1 : limit;
  return `${preview.slice(0, cutoff).trimEnd()}…`;
}

function NarrativeSections({
  sections,
  goal,
  objective,
  onSelect,
}: {
  sections: StrategicPlanElement[];
  goal?: Goal;
  objective?: Objective;
  onSelect: (selection: ArticleSelection) => void;
}) {
  if (sections.length === 0) return null;

  return (
    <>
      {sections.map((section) => {
        const items = orderedProfileChildren(section);
        const childlessNarrative =
          items.length === 0
            ? section.description?.trim() || section.text_value?.trim() || ""
            : "";
        if (items.length === 0 && !childlessNarrative) return null;
        return (
          <section key={section.id} className="border-t pt-6">
            <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">
              <button
                type="button"
                data-element-type={section.element_type}
                className="text-left decoration-1 underline-offset-4 hover:underline"
                onClick={() =>
                  onSelect({ type: "element", goal, objective, element: section })
                }
              >
                {narrativeSectionHeader(section)}
              </button>
            </h2>
            {items.length > 0 ? (
              <div className="mt-3">
                <ElementTitleLinkList
                  elements={items}
                  onOpen={(element) =>
                    onSelect({ type: "element", goal, objective, element })
                  }
                />
              </div>
            ) : (
              <div className="mt-3 text-sm leading-[26px] text-foreground">
                <NarrativeParagraphs
                  text={narrativeSectionSnippet(childlessNarrative)}
                />
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function GroupedCriticalInitiatives({
  initiatives,
  onSelect,
  goal,
  objective,
  alwaysShowKindHeadings = false,
}: {
  initiatives: StrategicPlanElement[];
  onSelect: (selection: ArticleSelection) => void;
  goal: Goal;
  objective?: Objective;
  alwaysShowKindHeadings?: boolean;
}) {
  const programs = initiatives.filter((element) => element.initiative_type === "program");
  const projects = initiatives.filter((element) => element.initiative_type === "project");
  const other = initiatives.filter(
    (element) => !["program", "project"].includes(element.initiative_type || "")
  );
  const groups = [
    { title: "Programs", items: programs },
    { title: "Projects", items: projects },
    { title: "Initiatives", items: other },
  ].filter((group) => group.items.length > 0);
  const showKindHeadings = alwaysShowKindHeadings || groups.length > 1;

  return (
    <div
      className={showKindHeadings ? "space-y-5" : undefined}
      data-initiative-list
    >
      {groups.map((group) => (
        <div key={group.title}>
          {showKindHeadings ? (
            <h3 className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              {group.title}
            </h3>
          ) : null}
          <div className={showKindHeadings ? "mt-2" : undefined}>
            <BulletList
              items={group.items}
              render={(element) => (
                <span data-initiative-kind={element.initiative_type || "initiative"}>
                  <button
                    type="button"
                    className="text-left decoration-1 underline-offset-4 hover:underline"
                    onClick={() => onSelect({ type: "element", goal, objective, element })}
                  >
                    {elementTitle(element)}
                  </button>
                  {element.description &&
                  element.description !== element.title &&
                  !titleEchoesDescription(element) ? (
                    <span className="mt-0.5 block text-muted-foreground">
                      {firstParagraph(element.description)}
                    </span>
                  ) : null}
                </span>
              )}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function ArticleBreadcrumb({
  selection,
  hierarchy,
  onSelect,
  className,
  showActiveTitle = false,
  orgIndex,
}: {
  selection: ArticleSelection;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
  className?: string;
  /** The active element's title fades in once the article has scrolled. */
  showActiveTitle?: boolean;
  /** Resolves a sub-component's parent org for its crumb. */
  orgIndex?: Map<string, OrgEntry>;
}) {
  const crumbs: Array<{ label: string; selection?: ArticleSelection }> = [
    { label: "Plan", selection: { type: "plan" } },
  ];

  if ("goal" in selection && selection.goal) {
    const parent = parentForGoal(hierarchy, selection.goal);
    if (parent?.type === "goal") {
      crumbs.push({
        label: goalDisplayReference(parent.goal),
        selection: { type: "goal", goal: parent.goal },
      });
    } else if (parent?.type === "objective" && parent.goal) {
      crumbs.push({
        label: goalDisplayReference(parent.goal),
        selection: { type: "goal", goal: parent.goal },
      });
      crumbs.push({
        label: `Objective ${parent.objective.number || ""}`.trim(),
        selection: { type: "objective", goal: parent.goal, objective: parent.objective },
      });
    } else if (parent?.type === "element" && parent.goal) {
      crumbs.push({
        label: goalDisplayReference(parent.goal),
        selection: { type: "goal", goal: parent.goal },
      });
      if (parent.objective) {
        crumbs.push({
          label: `Objective ${parent.objective.number || ""}`.trim(),
          selection: {
            type: "objective",
            goal: parent.goal,
            objective: parent.objective,
          },
        });
      }
      crumbs.push({
        label: elementDisplayLabel(parent.element),
        selection: {
          type: "element",
          goal: parent.goal,
          objective: parent.objective,
          element: parent.element,
        },
      });
    }
    crumbs.push({
      label: goalDisplayReference(selection.goal),
      selection: { type: "goal", goal: selection.goal },
    });
  }
  if ("objective" in selection && selection.objective && selection.goal) {
    crumbs.push({
      label: `Objective ${selection.objective.number}`,
      selection: { type: "objective", goal: selection.goal, objective: selection.objective },
    });
  }
  if (selection.type === "org") {
    // Sub-components breadcrumb through their parent org.
    const parent = selection.org.parentKey ? orgIndex?.get(selection.org.parentKey) : undefined;
    if (parent) {
      crumbs.push({
        label: parent.displayName,
        selection: { type: "org", org: parent },
      });
    }
    crumbs.push({ label: selection.org.displayName });
  }
  if (selection.type === "strategy") crumbs.push({ label: subObjectiveRefLabel(selection.element) });
  if (selection.type === "element") crumbs.push({ label: elementDisplayLabel(selection.element) });
  if (selection.type === "measure" && selection.element) {
    const element = selection.element;
    crumbs.push(
      element.element_type === "sub_objective" && selection.objective && selection.goal
        ? {
            label: subObjectiveRefLabel(element),
            selection: {
              type: "strategy",
              goal: selection.goal,
              objective: selection.objective,
              element,
            },
          }
        : {
            label: elementDisplayLabel(element),
            selection: {
              type: "element",
              goal: selection.goal,
              objective: selection.objective,
              element,
            },
          }
    );
  }
  if (selection.type === "measure")
    crumbs.push({
      label: measuresAreCalledMeasures([selection.measure]) ? "Measure" : "Indicator",
    });

  // The active crumb carries its title ("Objective 1.1: Strengthen the…"),
  // ellipsized so the trail never wraps out of control.
  const activeTitle =
    selection.type === "goal"
      ? selection.goal.title
      : selection.type === "objective"
        ? selection.objective.title
        : selection.type === "strategy" || selection.type === "element"
          ? elementTitle(selection.element)
          : selection.type === "measure"
            ? selection.measure.name
            : selection.type === "org"
              ? selection.org.fullName && selection.org.fullName !== selection.org.displayName
                ? selection.org.fullName
                : null
              : null;

  return (
    <nav className={cn("flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground", className)}>
      {crumbs.map((crumb, index) => (
        <span key={`${crumb.label}-${index}`} className="inline-flex min-w-0 items-center gap-2">
          {index > 0 ? <span>/</span> : null}
          {crumb.selection && index < crumbs.length - 1 ? (
            <button
              type="button"
              className="rounded-sm text-muted-foreground decoration-1 underline-offset-4 hover:text-foreground hover:underline"
              onClick={() => onSelect(crumb.selection!)}
            >
              {crumb.label}
            </button>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-3">
              <span className="font-medium text-foreground">{crumb.label}</span>
              {index === crumbs.length - 1 && activeTitle ? (
                <span
                  className={cn(
                    "inline-block max-w-[26rem] truncate align-bottom font-semibold text-foreground transition-opacity duration-300",
                    showActiveTitle ? "opacity-100" : "opacity-0"
                  )}
                >
                  {activeTitle}
                </span>
              ) : null}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

// The statement is the headline (a plan often highlights it in a callout
// box); surrounding prose is background, revealed on demand so the actual
// mission/vision keeps priority.
function StatementWithDescription({
  label,
  statement,
  description,
}: {
  label: string;
  statement: string;
  description?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  // Same inline sentence-end toggle as TruncatedNarrative: small semibold
  // sans, trailing the last word of whatever text is currently showing.
  const toggle = description ? (
    <button
      type="button"
      className="ml-1.5 text-xs font-sans font-semibold not-italic text-muted-foreground decoration-1 underline-offset-4 hover:underline"
      onClick={() => setExpanded((value) => !value)}
    >
      {expanded ? "Less" : "More…"}
    </button>
  ) : null;
  return (
    <div>
      <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">{label}</h2>
      <div className="mt-2 font-serif text-lg font-medium italic leading-8 text-foreground/75">
        <NarrativeParagraphs
          text={statement}
          trailing={expanded ? undefined : toggle}
          detectInlineNumberedList
        />
      </div>
      {expanded && description ? (
        <div className="mt-2 font-serif text-lg font-medium italic leading-8 text-foreground/75">
          <NarrativeParagraphs
            text={description}
            trailing={toggle}
            detectInlineNumberedList
          />
        </div>
      ) : null}
    </div>
  );
}

export function PlanArticle({
  document,
  goals,
  rootGoals,
  hierarchy,
  documentElements,
  orgIndex,
  onSelect,
}: {
  document: Document;
  goals: Goal[];
  rootGoals: Goal[];
  hierarchy: GoalHierarchy;
  documentElements: StrategicPlanElement[];
  orgIndex: Map<string, OrgEntry>;
  onSelect: (selection: ArticleSelection) => void;
}) {
  // Preserve source-declared roster rows in the index, but expose this section
  // only when at least one organization connects to plan content.
  const orgEntries = [...orgIndex.values()]
    .filter((entry) => entry.refs.length > 0 || entry.rosterRelation)
    .sort((a, b) => b.refs.length - a.refs.length || a.displayName.localeCompare(b.displayName));
  const connectedOrgContentCount = connectedPlanContentCount(orgEntries);
  const isTreasuryPlan =
    normalized(document.agency_abbreviation) === "treas" ||
    normalized(document.agency_name).includes("department of the treasury");
  const isSsaPlan =
    normalized(document.agency_abbreviation) === "ssa" ||
    normalized(document.agency_name).includes("social security administration");
  const chartOrgEntries = isTreasuryPlan
    ? orgEntries.filter((entry) =>
        isTreasuryFederalOrganization({
          stakeholder: entry.stakeholder,
          relations: entry.relations,
        })
      )
    : orgEntries;
  const rosterLabel = orgEntries.find((entry) => entry.rosterRelation?.agency_label)
    ?.rosterRelation?.agency_label;
  const planQuestions = documentElements.filter(
    (element) => element.element_type === "learning_agenda_question"
  );
  const planNarrativeSections = documentElements.filter(
    (element) =>
      isProfilePlanElement(element) &&
      element.element_type === "narrative_section" &&
      !element.parent_element_id
  );
  const documentElementGroups = PLAN_ELEMENT_SLOTS.map((slot) => ({
    key: slot.key,
    elements: documentElements.filter(
      (element) =>
        isProfilePlanElement(element) &&
        element.element_type === slot.key &&
        element.element_type !== "learning_agenda_question" &&
        element.element_type !== "narrative_section" &&
        !element.pinned &&
        !element.parent_element_id
    ),
  })).filter((group) => group.elements.length > 0);
  const objectives = goals.flatMap((goal) => goal.objectives);
  // All indicators and sub-objectives, including plan-wide element trees.
  const { measures, subObjectives } = buildPlanSummaryContent(
    goals,
    documentElements
  );
  const subObjectiveCount = subObjectives.length;
  const subGoalCount = standardizedSubgoals(hierarchy).length;

  return (
    <>
      <header>
        <p className="rise-in text-sm font-medium text-muted-foreground [animation-delay:180ms]">
          {document.agency_name || document.agency_abbreviation || "Federal agency"}
        </p>
        <h1 className="mt-4 -mb-[0.08em] overflow-hidden pb-[0.08em] font-manuka text-[68px] font-bold leading-[1.05] tracking-[0.005em] text-foreground">
          <span className="title-reveal block">
            {document.standardized_title || document.title}
          </span>
        </h1>
      </header>

      <section className="relative pt-6">
        <span
          aria-hidden="true"
          className="rule-draw absolute inset-x-0 top-0 h-px bg-border [animation-delay:300ms]"
        />
        <dl
          className={cn(
            "grid gap-4 text-sm",
            // Goals and objectives are always visible; subgoals,
            // sub-objectives, and measures appear when the plan has them.
            (() => {
              const tiles =
                2 +
                (subGoalCount > 0 ? 1 : 0) +
                (subObjectiveCount > 0 ? 1 : 0) +
                (measures.length > 0 ? 1 : 0);
              if (tiles === 3) return "sm:grid-cols-3";
              if (tiles === 4) return "grid-cols-2 md:grid-cols-4";
              if (tiles === 5) return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";
              return "sm:grid-cols-2";
            })()
          )}
        >
          <div className="rise-in [animation-delay:350ms]">
            <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">{pluralizeLabel(goalTierLabel(rootGoals[0]))}</dt>
            <dd className="rise-in mt-1 font-manuka text-5xl font-bold [animation-delay:440ms]">{hierarchy.topLevelGoals.length}</dd>
          </div>
          <div className="rise-in [animation-delay:400ms]">
            <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Objectives</dt>
            <dd className="rise-in mt-1 font-manuka text-5xl font-bold [animation-delay:490ms]">{objectives.length}</dd>
          </div>
          {subGoalCount > 0 ? (
            <div className="rise-in [animation-delay:450ms]">
              <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Subgoals</dt>
              <dd className="rise-in mt-1 font-manuka text-5xl font-bold [animation-delay:540ms]">{subGoalCount}</dd>
            </div>
          ) : null}
          {subObjectiveCount > 0 ? (
            <div className="rise-in [animation-delay:500ms]">
              <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">{subObjectiveGroupLabel(subObjectives)}</dt>
              <dd className="rise-in mt-1 font-manuka text-5xl font-bold [animation-delay:590ms]">{subObjectiveCount}</dd>
            </div>
          ) : null}
          {measures.length > 0 ? (
            <div className="rise-in [animation-delay:550ms]">
              <dt className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Measures</dt>
              <dd className="rise-in mt-1 font-manuka text-5xl font-bold [animation-delay:640ms]">{measures.length}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      {document.mission || document.vision ? (
        <section className="border-t pt-6">
          <div className="space-y-5">
            {document.mission ? (
              <StatementWithDescription
                label="Mission"
                statement={document.mission}
                description={document.mission_description}
              />
            ) : null}
            {document.vision ? (
              <StatementWithDescription
                label="Vision"
                statement={document.vision}
                description={document.vision_description}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {(() => {
        // ONE item per plan can be pinned to the front page — a goal or a
        // document-level subgoal (NDCS's Strategy Goal). Header + title +
        // the first indicator's trend card when one exists.
        const pinnedElement = documentElements.find(
          (element) => isProfilePlanElement(element) && element.pinned
        );
        const pinnedGoal = pinnedElement ? undefined : goals.find((goal) => goal.pinned);
        if (!pinnedElement && !pinnedGoal) return null;
        const kindLabel = pinnedElement
          ? elementTypeLabel(pinnedElement)
          : goalTierLabel(pinnedGoal!);
        const title = pinnedElement ? elementTitle(pinnedElement) : pinnedGoal!.title;
        const open = () =>
          onSelect(
            pinnedElement
              ? { type: "element", element: pinnedElement }
              : { type: "goal", goal: pinnedGoal! }
          );
        const measure = pinnedElement
          ? (pinnedElement.measures || [])[0]
          : measureRowsForGoal(pinnedGoal!)[0]?.measure;
        return (
          <section className="border-t pt-6">
            <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">
              {kindLabel}
            </h2>
            <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <button
                type="button"
                className="mt-[1px] flex h-6 w-6 items-center justify-center rounded-full bg-white text-foreground"
                aria-label={`Open ${kindLabel}: ${title}`}
                onClick={open}
              >
                <PriorityMarkerIcon />
              </button>
              <button
                type="button"
                className="block text-left font-cond text-xl font-semibold leading-[28px] text-foreground decoration-1 underline-offset-4 hover:underline"
                onClick={open}
              >
                {title}
              </button>
            </div>
            {measure ? (
              <div className="mt-4">
                <MeasureTrendCard
                  measure={measure}
                  onOpen={() =>
                    onSelect(
                      pinnedElement
                        ? { type: "measure", element: pinnedElement, measure }
                        : { type: "measure", goal: pinnedGoal!, measure }
                    )
                  }
                />
              </div>
            ) : null}
          </section>
        );
      })()}

      <ArticleSection title={pluralizeLabel(goalTierLabel(rootGoals[0]))}>
        <ol className="space-y-5 text-sm leading-[26px]">
          {rootGoals.map((goal) => (
            <li key={goal.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <button
                type="button"
                className="mt-[1px] flex h-6 w-6 items-center justify-center rounded-full bg-white font-serif text-[13px] font-bold proportional-nums text-foreground"
                onClick={() => onSelect({ type: "goal", goal })}
              >
                {cleanGoalNumber(goal.number)}
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  className="block text-left font-cond text-xl font-semibold leading-[28px] text-foreground decoration-1 underline-offset-4 hover:underline"
                  onClick={() => onSelect({ type: "goal", goal })}
                >
                  {goal.title}
                </button>
                {goalSubtitle(goal) ? (
                  <p className="mt-0.5 text-sm font-semibold leading-6 text-foreground">{goalSubtitle(goal)}</p>
                ) : null}
                {goal.description ? (
                  // Long chapter intros collapse at a generous limit; More
                  // reveals the full description in place.
                  <TruncatedNarrative
                    text={goal.description}
                    className="mt-1 text-muted-foreground"
                    firstSentenceOnly
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </ArticleSection>

      {connectedOrgContentCount > 0 ? (
        <ArticleSection title={rosterLabel ? pluralizeLabel(rosterLabel) : "Organizations"}>
          <div className="mt-6">
            <OrgPillCloud entries={orgEntries} onSelect={onSelect} />
          </div>
          <OrgBubbleChart entries={chartOrgEntries} onSelect={onSelect} />
        </ArticleSection>
      ) : null}

      {planQuestions.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(planQuestions, "learning_agenda_question", "Questions")}
        >
          <ol className="space-y-4">
            {planQuestions.map((question) => (
              <li key={question.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                <span className="mt-[5px] text-xs font-medium leading-4 tabular-nums text-muted-foreground">
                  {question.number}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-6 text-foreground">
                    {question.title}
                  </p>
                  {(question.children ?? []).length > 0 ? (
                    <ol className="mt-1.5 space-y-1.5">
                      {(question.children ?? []).map((sub) => (
                        <li
                          key={sub.id}
                          className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"
                        >
                          <span className="mt-[5px] text-xs font-medium leading-4 tabular-nums text-muted-foreground">
                            {sub.number}
                          </span>
                          <p className="text-sm leading-6 text-muted-foreground">{sub.title}</p>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </ArticleSection>
      ) : null}

      {!isSsaPlan ? (
        <NarrativeSections
          sections={planNarrativeSections}
          onSelect={onSelect}
        />
      ) : null}

      {documentElementGroups.map((group) => (
        <ArticleSection
          key={group.key}
          title={elementGroupLabel(
            group.elements,
            group.key,
            PLAN_CONCEPTS_BY_KEY[group.key]?.metaLabel || group.key.replace(/_/g, " ")
          )}
        >
          <div className="space-y-4">
            {groupByCategory(group.elements).map((categoryGroup, groupIndex) => (
              <div key={categoryGroup.category ?? `${group.key}-${groupIndex}`}>
                {categoryGroup.category ? (
                  <h3 className="mb-2 text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                    {categoryGroup.category}
                  </h3>
                ) : null}
                <ElementTitleLinkList
                  elements={categoryGroup.elements}
                  onOpen={(element) => onSelect({ type: "element", element })}
                />
              </div>
            ))}
          </div>
        </ArticleSection>
      ))}
    </>
  );
}

const CALLOUT_TAG_LABELS: Record<string, string> = {
  human_impact: "Human Impact",
  case_study: "Case Study",
};

function calloutTags(callout: StrategicPlanElement): string[] {
  return (callout.tags || [])
    .map((tag) => CALLOUT_TAG_LABELS[tag.trim()])
    .filter((label): label is string => Boolean(label));
}

// The plan's own label for the box, number included ("Text Box 3").
function calloutJargon(callout: StrategicPlanElement): string {
  return callout.agency_label || "Callout";
}

export function GoalArticle({
  goal,
  hierarchy,
  onSelect,
  onOpenOrg,
}: {
  goal: Goal;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
  onOpenOrg?: (relation: PlanElementStakeholderRelation) => void;
}) {
  const critical = goalPlanElements(goal, "critical_initiative");
  const learning = goalPlanElements(goal, "learning_agenda_question");
  const outcomes = goalPlanElements(goal, "desired_outcome");
  const goalWhys = goalPlanElements(goal, "why_statement");
  const goalHows = goalPlanElements(goal, "how_statement");
  const goalNarrativeSections = goalPlanElements(goal, "narrative_section");
  const externalFactors = goalPlanElements(goal, "external_factor");
  const targetStatements = goalPlanElements(goal, "target_statement");
  const goalStrategies = goalPlanElements(goal, "sub_objective");
  const callouts = goalPlanElements(goal, "callout");
  const rows = measureRowsForGoal(goal, hierarchy);
  const goalHasContentBeyondDescription =
    outcomes.length > 0 ||
    goal.objectives.length > 0 ||
    goalWhys.length > 0 ||
    goalHows.length > 0 ||
    goalNarrativeSections.length > 0 ||
    externalFactors.length > 0 ||
    targetStatements.length > 0 ||
    goalStrategies.length > 0 ||
    callouts.length > 0 ||
    learning.length > 0 ||
    critical.length > 0 ||
    rows.length > 0 ||
    (goal.stakeholder_relations || []).length > 0;

  return (
    <>
      <header>
        <ArticleHeaderTopRow page={goal.source_page}>
          <Badge variant="outline">{goalDisplayReference(goal)}</Badge>
          {goal.goal_category ? <Badge variant="secondary">{goal.goal_category}</Badge> : null}
          <ReviewFlagBadge flag={goal.review_flag} />
        </ArticleHeaderTopRow>
        <h1 className="mt-5 font-manuka text-5xl font-bold leading-[1.1] text-foreground">{goal.title}</h1>
        {goalSubtitle(goal) ? (
          <p className="mt-2 text-lg font-semibold leading-7 text-foreground">{goalSubtitle(goal)}</p>
        ) : null}
        {goal.description ? (
          <TruncatedNarrative
            text={goal.description}
            truncate={goalHasContentBeyondDescription}
            className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75"
          />
        ) : null}
      </header>

      {goalWhys.length > 0 ? (
        <ArticleSection title={elementGroupLabel(goalWhys, "why_statement", "Why")}>
          <div className="space-y-3">
            {goalWhys.map((why) => (
              <p key={why.id} className="text-sm leading-[26px] text-foreground">
                {semanticElementText(why)}
              </p>
            ))}
          </div>
        </ArticleSection>
      ) : null}

      {(() => {
        // The goal page aggregates every org involved beneath the goal —
        // dropping a role here would contradict the plan's own roster
        // (DOL's framework table lists supports alongside leads).
        const pool = goal.stakeholder_relations || [];
        const relationGroups = [
          { fallback: "Owners", relations: pool.filter((r) => r.role === "lead") },
          { fallback: "Supporting", relations: pool.filter((r) => r.role === "support") },
          { fallback: "Beneficiaries", relations: pool.filter((r) => r.role === "beneficiary") },
          { fallback: "External Partners", relations: pool.filter((r) => r.role === "external_partner") },
        ]
          .map((group) => ({ ...group, label: roleGroupLabel(group.relations, group.fallback) }))
          .filter((group) => uniqueRelations(group.relations).length > 0);
        if (relationGroups.length === 0) return null;
        const totalOrgs = relationGroups.reduce(
          (sum, group) => sum + uniqueRelations(group.relations).length,
          0
        );
        return (
          <ArticleSection title={totalOrgs === 1 ? "Organization" : "Organizations"}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {relationGroups.map((group) => (
                <RelationInlineList
                  key={group.label}
                  label={group.label}
                  relations={group.relations}
                  showLabel={relationGroups.length > 1}
                  onOpenRelation={onOpenOrg}
                />
              ))}
            </dl>
          </ArticleSection>
        );
      })()}

      {outcomes.length > 0 ? (
        <ArticleSection
          title={
            outcomes.length > 1
              ? elementGroupLabel(outcomes, "desired_outcome", "Desired Outcomes")
              : elementTypeLabel(outcomes[0])
          }
        >
          {outcomes.length > 1 ? (
            <BulletList
              items={outcomes}
              render={(outcome) => <span>{semanticElementText(outcome)}</span>}
            />
          ) : (
            <>
              <p className="text-sm leading-[26px] text-foreground">
                {semanticElementText(outcomes[0])}
              </p>
              {(outcomes[0].measures || []).length > 0 ? (
                <div className="mt-4">
                  <IndicatorGroups
                    items={outcomes[0].measures || []}
                    getMeasure={(measure) => measure}
                    render={(measure) => (
                      <IndicatorContent
                        measure={measure}
                        onOpen={() =>
                          onSelect({ type: "measure", goal, element: outcomes[0], measure })
                        }
                      />
                    )}
                  />
                </div>
              ) : null}
            </>
          )}
        </ArticleSection>
      ) : null}

      {goal.objectives.length > 0 ? (
      <ArticleSection title="Objectives">
        <ol className="divide-y divide-border">
          {goal.objectives.map((objective, index) => {
            const objectiveMeasureRows = measureRowsForObjective(objective, hierarchy);
            const indicatorCount = objectiveMeasureRows.length;
            const strategyList = strategyElements(objective);
            const directGoalLikeChildren = directGoalLikeChildrenForObjective(
              hierarchy,
              objective
            );
            const subGoalCount = directGoalLikeChildren.length;
            const indicatorsItem =
              indicatorCount > 0
                ? `${indicatorCount} ${countNoun(indicatorCount, indicatorNoun(objectiveMeasureRows.map((row) => row.measure)))}`
                : null;
            const elementItems = [
              subGoalCount > 0 ? `${subGoalCount} ${countNoun(subGoalCount, "goal")}` : null,
              strategyList.length > 0
                ? `${strategyList.length} ${countNoun(strategyList.length, subObjectiveNoun(strategyList))}`
                : null,
            ];
            // Indicators count always renders last in objective metadata.
            const meta = [...elementItems, indicatorsItem].filter(Boolean) as string[];
            return (
              // Same clickable-row treatment as the sub-goal list: rows with
              // metadata promise a fuller profile behind the click.
              <li
                key={objective.id}
                className="group/objrow grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3 first:pt-0 last:pb-0"
                onClick={() => onSelect({ type: "objective", goal, objective })}
              >
                <span
                  aria-hidden="true"
                  className="mt-[2px] flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-foreground group-hover/objrow:bg-[#e8e4e3]"
                >
                  {formatObjectiveNumber(goal, objective, index)}
                </span>
                <div className="min-w-0">
                  <span className="block text-left text-[15px] font-semibold leading-6 text-foreground decoration-1 underline-offset-4 group-hover/objrow:underline">
                    {objective.title}
                  </span>
                  {meta.length > 0 ? (
                    <div className="mt-[3px] flex flex-wrap gap-3 text-[11px] font-medium text-muted-foreground">
                      {meta.map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </ArticleSection>
      ) : null}

      {goalHows.length > 0 ? (
        <ArticleSection title={elementGroupLabel(goalHows, "how_statement", "How")}>
          <div className="space-y-3">
            {goalHows.map((how) => (
              <p key={how.id} className="text-sm leading-[26px] text-foreground">
                {semanticElementText(how)}
              </p>
            ))}
          </div>
        </ArticleSection>
      ) : null}

      <NarrativeSections
        sections={goalNarrativeSections}
        goal={goal}
        onSelect={onSelect}
      />

      {externalFactors.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(externalFactors, "external_factor", "External Factors")}
        >
          <ElementTitleLinkList
            elements={externalFactors}
            onOpen={(element) => onSelect({ type: "element", goal, element })}
          />
        </ArticleSection>
      ) : null}

      {targetStatements.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(targetStatements, "target_statement", "Targets")}
        >
          <StructuredElementList
            elements={targetStatements}
            onOpen={(element) => onSelect({ type: "element", goal, element })}
          />
        </ArticleSection>
      ) : null}

      {learning.length > 0 ? (
        <ArticleSection title={elementGroupLabel(learning, "learning_agenda_question", "Questions")}>
          <BulletList
            items={learning}
            render={(element) => (
              <button
                type="button"
                className="text-left decoration-1 underline-offset-4 hover:underline"
                onClick={() => onSelect({ type: "element", goal, element })}
              >
                {elementTitle(element)}
              </button>
            )}
          />
        </ArticleSection>
      ) : null}

      {goalStrategies.length > 0 ? (
        <ArticleSection title={subObjectiveGroupLabel(goalStrategies)}>
          <ul className="space-y-4">
            {goalStrategies.map((strategy, index) => {
              const description = strategy.description?.trim() || "";
              const hasSupportingParagraph = Boolean(
                description && description !== strategy.title?.trim()
              );
              return (
                <li key={strategy.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                  <span aria-hidden="true" className="mt-[5px] text-left text-xs font-medium leading-4 tabular-nums text-muted-foreground">
                    {strategy.number ?? `${strategy.sequence ?? index + 1}.`}
                  </span>
                  <span className="min-w-0">
                    <button
                      type="button"
                      className={cn(
                        "block text-left text-[15px] leading-6 text-foreground decoration-1 underline-offset-4 hover:underline",
                        hasSupportingParagraph ? "font-semibold" : "font-normal"
                      )}
                      data-has-supporting-paragraph={hasSupportingParagraph}
                      onClick={() => onSelect({ type: "element", goal, element: strategy })}
                    >
                      {elementTitle(strategy)}
                    </button>
                    {hasSupportingParagraph ? (
                      <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{firstParagraph(description)}</p>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </ArticleSection>
      ) : null}

      {callouts.length > 0 ? (
        <ArticleSection title={callouts.length === 1 ? "Callout" : "Callouts"}>
          <div className="space-y-4">
            {callouts.map((callout) => (
              <div key={callout.id} className="rounded-lg border border-border px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">{calloutJargon(callout)}</Badge>
                  {calloutTags(callout).map((tag) => (
                    <Badge key={tag} variant="secondary">{tag}</Badge>
                  ))}
                </div>
                <button
                  type="button"
                  className="mt-2 block text-left text-sm font-semibold leading-6 text-foreground decoration-1 underline-offset-4 hover:underline"
                  onClick={() => onSelect({ type: "element", goal, element: callout })}
                >
                  {elementTitle(callout)}
                </button>
                {callout.description ? (
                  <div className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    <TruncatedNarrative text={callout.description} limit={450} toggleClassName="text-xs" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </ArticleSection>
      ) : null}

      {critical.length > 0 ? (
        <ArticleSection title="Critical Programs And Projects">
          <GroupedCriticalInitiatives
            initiatives={critical}
            onSelect={onSelect}
            goal={goal}
            alwaysShowKindHeadings
          />
        </ArticleSection>
      ) : null}

      <MeasureRowIndicatorSection rows={rows} goal={goal} onSelect={onSelect} />

    </>
  );
}

export function ObjectiveArticle({
  goal,
  objective,
  hierarchy,
  onSelect,
  onOpenOrg,
}: {
  goal: Goal;
  objective: Objective;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
  onOpenOrg?: (relation: PlanElementStakeholderRelation) => void;
}) {
  const statement = objectiveStatement(objective);
  const why = whyStatement(objective);
  const hows = objectivePlanElements(objective, "how_statement");
  const narrativeSections = objectivePlanElements(objective, "narrative_section");
  const outcomes = desiredOutcomes(objective);
  const externalFactors = objectivePlanElements(objective, "external_factor");
  const targetStatements = objectivePlanElements(objective, "target_statement");
  const strategies = strategyElements(objective);
  const subGoals = subGoalElements(objective);
  const contributingPrograms = objectivePlanElements(objective, "critical_initiative");
  const externalCollaborations = objectivePlanElements(objective, "external_collaboration");
  const rows = measureRowsForObjective(objective, hierarchy);
  const objectiveHasContentBeyondDescription =
    Boolean(why) ||
    hows.length > 0 ||
    narrativeSections.length > 0 ||
    outcomes.length > 0 ||
    externalFactors.length > 0 ||
    targetStatements.length > 0 ||
    subGoals.length > 0 ||
    strategies.length > 0 ||
    contributingPrograms.length > 0 ||
    externalCollaborations.length > 0 ||
    rows.length > 0 ||
    stakeholderRelationsForObjective(objective).length > 0;
  const rawStatement = objective.description || (statement ? semanticElementText(statement) : "");
  // A description that merely echoes the title adds nothing — skip it.
  const headerStatement =
    rawStatement &&
    normalized(rawStatement).replace(/\.+$/, "") !== normalized(objective.title || "")
      ? rawStatement
      : "";

  return (
    <>
      <header>
        <ArticleHeaderTopRow page={objective.source_page}>
          <Badge variant="outline">Objective {objective.number}</Badge>
          <ReviewFlagBadge flag={objective.review_flag} />
        </ArticleHeaderTopRow>
        <h1 className="mt-5 font-manuka text-5xl font-bold leading-[1.1] text-foreground">{objective.title}</h1>
        {rows.length > 0 ? (
          <ArticleHeaderMeta>
            <Badge variant="secondary">{rows.length} {countNoun(rows.length, indicatorNoun(rows.map((row) => row.measure)))}</Badge>
          </ArticleHeaderMeta>
        ) : null}
        {headerStatement ? (
          <TruncatedNarrative
            text={headerStatement}
            truncate={objectiveHasContentBeyondDescription}
            className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75"
          />
        ) : null}
      </header>

      {why ? (
        <ArticleSection title="Why">
          <p className="text-sm leading-[26px] text-foreground">{semanticElementText(why)}</p>
        </ArticleSection>
      ) : null}

      {hows.length > 0 ? (
        <ArticleSection title="How">
          <BulletList
            items={hows}
            render={(element) => <span>{semanticElementText(element)}</span>}
          />
        </ArticleSection>
      ) : null}

      <NarrativeSections
        sections={narrativeSections}
        goal={goal}
        objective={objective}
        onSelect={onSelect}
      />

      {externalFactors.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(externalFactors, "external_factor", "External Factors")}
        >
          <ElementTitleLinkList
            elements={externalFactors}
            onOpen={(element) => onSelect({ type: "element", goal, objective, element })}
          />
        </ArticleSection>
      ) : null}

      {targetStatements.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(targetStatements, "target_statement", "Targets")}
        >
          <StructuredElementList
            elements={targetStatements}
            onOpen={(element) => onSelect({ type: "element", goal, objective, element })}
          />
        </ArticleSection>
      ) : null}

      {outcomes.length > 0 ? (
        <ArticleSection title="Desired Outcomes">
          <BulletList
            items={outcomes}
            render={(element) => (
              <button
                type="button"
                className="text-left decoration-1 underline-offset-4 hover:underline"
                onClick={() => onSelect({ type: "element", goal, objective, element })}
              >
                {elementTitle(element)}
              </button>
            )}
          />
        </ArticleSection>
      ) : null}

      {(() => {
        const relationGroups = [
          { fallback: "Owners", relations: roleRelationsForObjective(objective, "lead") },
          { fallback: "Supporting", relations: supportRelationsForObjective(objective) },
          { fallback: "Beneficiaries", relations: roleRelationsForObjective(objective, "beneficiary") },
          { fallback: "External Partners", relations: roleRelationsForObjective(objective, "external_partner") },
        ]
          .map((group) => ({ ...group, label: roleGroupLabel(group.relations, group.fallback) }))
          .filter((group) => uniqueRelations(group.relations).length > 0);
        if (relationGroups.length === 0) return null;
        const totalOrgs = relationGroups.reduce(
          (sum, group) => sum + uniqueRelations(group.relations).length,
          0
        );
        return (
          <ArticleSection title={totalOrgs === 1 ? "Organization" : "Organizations"}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {relationGroups.map((group) => (
                <RelationInlineList
                  key={group.label}
                  label={group.label}
                  relations={group.relations}
                  showLabel={relationGroups.length > 1}
                  onOpenRelation={onOpenOrg}
                />
              ))}
            </dl>
          </ArticleSection>
        );
      })()}

      {subGoals.length > 0 ? (
        // Every sub-goal (performance goal / APG) gets the card treatment;
        // the header just pluralizes by count.
        <ArticleSection
          title={subGoals.length === 1 ? elementTypeLabel(subGoals[0]) : subGoalGroupLabel(subGoals)}
        >
          <div className="divide-y divide-border">
            {subGoals.map((subGoal, subGoalIndex) => {
              // Inner layout mirrors the objectives list: ordinal on the
              // left, title, metadata counts below.
              const childList = subGoal.children || [];
              const subGoalMeasures = [
                ...(subGoal.measures || []),
                ...childList.flatMap((child) => child.measures || []),
              ];
              const meta = [
                childList.length > 0
                  ? `${childList.length} ${countNoun(childList.length, elementTypeLabel(childList[0]).toLowerCase())}`
                  : null,
                subGoalMeasures.length > 0
                  ? `${subGoalMeasures.length} ${countNoun(subGoalMeasures.length, indicatorNoun(subGoalMeasures))}`
                  : null,
              ].filter(Boolean) as string[];
              return (
                <div
                  key={subGoal.id}
                  className="group/subgoal grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3 pl-0 pr-3.5"
                  onClick={() => onSelect({ type: "element", goal, objective, element: subGoal })}
                >
                  <button
                    type="button"
                    className="mt-[2px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground group-[:hover:not(:has([data-apg]:hover))]/subgoal:bg-[#e8e4e3]"
                  >
                    {subGoal.sequence ?? subGoalIndex + 1}
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="block text-left text-[15px] font-semibold leading-6 text-foreground decoration-1 underline-offset-4 group-[:hover:not(:has([data-apg]:hover))]/subgoal:underline"
                    >
                      {elementTitle(subGoal)}
                    </button>
                    {meta.length > 0 ? (
                      // Same size/weight as the strategy tree's metadata pills.
                      <div className="mt-[3px] flex flex-wrap gap-3 text-[11px] font-medium text-muted-foreground">
                        {meta.map((item) => (
                          <span key={item}>{item}</span>
                        ))}
                      </div>
                    ) : null}
                    {childList.map((child) => (
                      // The whole child card navigates to the child, shielding
                      // clicks from the surrounding row's own navigation.
                      <div
                        key={child.id}
                        data-apg
                        className="group/apg mt-2 cursor-pointer rounded-md border border-border px-3.5 py-3 hover:border-muted-foreground/30"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelect({ type: "element", goal, objective, element: child });
                        }}
                      >
                        {child.agency_label ? (
                          <Badge variant="outline" className="text-[11px]">{child.agency_label}</Badge>
                        ) : null}
                        <button
                          type="button"
                          className="mt-2.5 block text-left text-xs font-semibold leading-5 text-foreground decoration-1 underline-offset-4 group-hover/apg:underline"
                          onClick={(event) => {
                            event.stopPropagation();
                            onSelect({ type: "element", goal, objective, element: child });
                          }}
                        >
                          {elementTitle(child)}
                        </button>
                        {child.description && child.description !== child.title ? (
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{child.description}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </ArticleSection>
      ) : null}

      {strategies.length > 0 ? (
        <ArticleSection title={subObjectiveGroupLabel(strategies)}>
          <div className="space-y-6">
            {groupByCategory(strategies).map((group, index) => (
              <div key={group.category ?? `group-${index}`}>
                {group.category ? (
                  <h3 className="mb-3 text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                    {group.category}
                  </h3>
                ) : null}
                {(() => {
                  // Metadata rows promise a fuller profile — they get the
                  // clickable connected-row treatment; plain groups keep the
                  // simple list.
                  const groupHasMeta = group.elements.some(
                    (strategy) => (strategy.measures || []).length > 0 || fiscalPeriod(strategy)
                  );
                  return (
                    <ul className={groupHasMeta ? "divide-y divide-border" : "space-y-2"}>
                      {group.elements.map((strategy) => {
                        const meta = [
                          (strategy.measures || []).length > 0
                            ? `${(strategy.measures || []).length} ${countNoun((strategy.measures || []).length, indicatorNoun(strategy.measures || []))}`
                            : null,
                          fiscalPeriod(strategy),
                        ].filter(Boolean) as string[];
                        if (!groupHasMeta) {
                          // Title-only rows read as a simple bullet list (the
                          // Critical Programs & Projects treatment), not a
                          // numbered table of contents.
                          return (
                            <li
                              key={strategy.id}
                              className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2 pl-2 text-sm leading-6 text-foreground"
                            >
                              <span aria-hidden="true" className="mt-[0.62em] h-1.5 w-1.5 justify-self-center rounded-full bg-foreground" />
                              <span className="min-w-0">
                                <button
                                  type="button"
                                  className="text-left decoration-1 underline-offset-4 hover:underline"
                                  onClick={() => onSelect({ type: "strategy", goal, objective, element: strategy })}
                                >
                                  {elementTitle(strategy)}
                                </button>
                              </span>
                            </li>
                          );
                        }
                        return (
                          <li
                            key={strategy.id}
                            className="group/strategyrow grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3 first:pt-0 last:pb-0"
                            onClick={() => onSelect({ type: "strategy", goal, objective, element: strategy })}
                          >
                            <span
                              aria-hidden="true"
                              className="mt-[2px] flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-foreground group-hover/strategyrow:bg-[#e8e4e3]"
                            >
                              {strategy.number ?? strategy.sequence ?? strategies.indexOf(strategy) + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="block text-left text-[15px] font-normal leading-6 text-foreground decoration-1 underline-offset-4 group-hover/strategyrow:underline">
                                {elementTitle(strategy)}
                              </span>
                              {meta.length > 0 ? (
                                <div className="mt-[3px] flex flex-wrap gap-3 text-[11px] font-medium text-muted-foreground">
                                  {meta.map((item) => (
                                    <span key={item}>{item}</span>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
              </div>
            ))}
          </div>
        </ArticleSection>
      ) : null}

      {contributingPrograms.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(
            contributingPrograms,
            "critical_initiative",
            "Initiatives, Programs & Projects"
          )}
        >
          <GroupedCriticalInitiatives
            initiatives={contributingPrograms}
            onSelect={onSelect}
            goal={goal}
            objective={objective}
          />
        </ArticleSection>
      ) : null}

      {externalCollaborations.length > 0 ? (
        <ArticleSection
          title={elementGroupLabel(
            externalCollaborations,
            "external_collaboration",
            "External Collaborations"
          )}
        >
          <div className="space-y-2">
            {externalCollaborations.map((collaboration) =>
              (collaboration.children || []).length > 0 ? (
                <div key={collaboration.id}>
                  <button
                    type="button"
                    className="text-left text-sm leading-6 text-foreground decoration-1 underline-offset-4 hover:underline"
                    onClick={() =>
                      onSelect({ type: "element", goal, objective, element: collaboration })
                    }
                  >
                    {semanticElementText(collaboration)}
                  </button>
                  <div className="mt-3">
                    <BulletList
                      items={collaboration.children || []}
                      render={(child) => (
                        <button
                          type="button"
                          className="text-left decoration-1 underline-offset-4 hover:underline"
                          onClick={() =>
                            onSelect({ type: "element", goal, objective, element: child })
                          }
                        >
                          {semanticElementText(child)}
                        </button>
                      )}
                    />
                  </div>
                </div>
              ) : (
                <BulletList
                  key={collaboration.id}
                  items={[collaboration]}
                  render={(item) => (
                    <button
                      type="button"
                      className="text-left decoration-1 underline-offset-4 hover:underline"
                      onClick={() =>
                        onSelect({ type: "element", goal, objective, element: item })
                      }
                    >
                      {semanticElementText(item)}
                    </button>
                  )}
                />
              )
            )}
          </div>
        </ArticleSection>
      ) : null}

      <MeasureRowIndicatorSection
        rows={rows}
        goal={goal}
        objective={objective}
        onSelect={onSelect}
      />
    </>
  );
}

function StrategyArticle({
  goal,
  objective,
  element,
  onSelect,
  onOpenOrg,
}: {
  goal: Goal;
  objective: Objective;
  element: StrategicPlanElement;
  onSelect: (selection: ArticleSelection) => void;
  onOpenOrg?: (relation: PlanElementStakeholderRelation) => void;
}) {
  return (
    <>
      <header>
        <ArticleHeaderTopRow page={element.source_page}>
          <Badge variant="outline">{subObjectiveRefLabel(element)}</Badge>
        </ArticleHeaderTopRow>
        {element.category ? (
          <p className="mt-5 text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            {element.category}
          </p>
        ) : null}
        <h1 className={cn("font-manuka text-5xl font-bold leading-[1.1] text-foreground", element.category ? "mt-2" : "mt-5")}>
          {elementTitle(element)}
        </h1>
        {fiscalPeriod(element) ? (
          <ArticleHeaderMeta>
            <Badge variant="secondary">{fiscalPeriod(element)}</Badge>
          </ArticleHeaderMeta>
        ) : null}
        {element.description && element.description !== element.title ? (
          <p className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75">{element.description}</p>
        ) : null}
      </header>

      {element.stakeholder_relations && element.stakeholder_relations.length > 0 ? (
        <ArticleSection
          title={uniqueRelations(element.stakeholder_relations).length === 1 ? "Organization" : "Organizations"}
        >
          <dl className="grid gap-4 sm:grid-cols-2">
            <RelationInlineList
              label="Related Organizations"
              relations={element.stakeholder_relations}
              showLabel={false}
              onOpenRelation={onOpenOrg}
            />
          </dl>
        </ArticleSection>
      ) : null}

      {(element.measures || []).length > 0 ? (
        (() => {
          const measures = element.measures || [];
          const cards = measures.filter(hasChartableMeasureTrend);
          const rest = measures.filter((measure) => !hasChartableMeasureTrend(measure));
          const listView = (
            <IndicatorGroups
              items={measures}
              getMeasure={(measure) => measure}
              render={(measure) => (
                <IndicatorContent
                  measure={measure}
                  onOpen={() => onSelect({ type: "measure", goal, objective, element, measure })}
                />
              )}
            />
          );
          const chartsView = (
            <>
              <div className="flex flex-col gap-4">
                {cards.map((measure) => (
                  <MeasureTrendCard
                    key={measure.id}
                    measure={measure}
                    onOpen={() => onSelect({ type: "measure", goal, objective, element, measure })}
                  />
                ))}
              </div>
              {rest.length > 0 ? (
                <div className="mt-4">
                  <IndicatorGroups
                    items={rest}
                    getMeasure={(measure) => measure}
                    render={(measure) => (
                      <IndicatorContent
                        measure={measure}
                        onOpen={() => onSelect({ type: "measure", goal, objective, element, measure })}
                      />
                    )}
                  />
                </div>
              ) : null}
            </>
          );
          return (
            <IndicatorSection
              title={indicatorHeading(measures)}
              hasCharts={cards.length > 0}
              list={listView}
              charts={chartsView}
            />
          );
        })()
      ) : null}
    </>
  );
}

export function ElementArticle({
  goal,
  objective,
  element,
  hierarchy,
  onSelect,
  onOpenOrg,
}: {
  goal?: Goal;
  objective?: Objective;
  element: StrategicPlanElement;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
  onOpenOrg?: (relation: PlanElementStakeholderRelation) => void;
}) {
  // A parent element rolls up its nested elements and attached goals while
  // each row retains its real owner for navigation.
  const elementChildren = profileElementChildren(element);
  const childNarrativeSections = elementChildren.filter(
    (child) => child.element_type === "narrative_section"
  );
  const elementMeasureRows: MeasureRow[] = [
    ...(element.measures || []).map((measure) => ({ measure, objective, element })),
    ...elementChildren.flatMap((child) =>
      (child.measures || []).map((measure) => ({ measure, objective, element: child }))
    ),
  ];
  const seenElementMeasures = new Set(elementMeasureRows.map((row) => row.measure.id));
  for (const goalId of descendantGoalIdsForElement(hierarchy, element)) {
    const attached = hierarchy.goalsById.get(goalId);
    if (!attached) continue;
    for (const row of measureRowsForGoal(attached)) {
      if (seenElementMeasures.has(row.measure.id)) continue;
      seenElementMeasures.add(row.measure.id);
      elementMeasureRows.push({ ...row, goal: row.goal || attached });
    }
  }
  return (
    <>
      <header>
        <ArticleHeaderTopRow page={element.source_page}>
          <Badge variant="outline">
            {element.element_type === "narrative_section"
              ? metaLabelSingular("narrative_section") || "Narrative section"
              : elementDisplayLabel(element)}
          </Badge>
        </ArticleHeaderTopRow>
        <h1 className="mt-5 font-manuka text-5xl font-bold leading-[1.1] text-foreground">{elementTitle(element)}</h1>
        {element.initiative_type || calloutTags(element).length > 0 ? (
          <ArticleHeaderMeta>
            {element.initiative_type ? (
              <Badge variant="secondary" className="capitalize">{element.initiative_type.replace(/_/g, " ")}</Badge>
            ) : null}
            {calloutTags(element).map((tag) => (
              <Badge key={tag} variant="secondary">{tag}</Badge>
            ))}
          </ArticleHeaderMeta>
        ) : null}
        {elementBody(element) && elementBody(element) !== elementTitle(element) ? (
          <TruncatedNarrative
            text={elementBody(element)!}
            truncate={
              (element.stakeholder_relations || []).length > 0 ||
              elementChildren.length > 0 ||
              elementMeasureRows.length > 0
            }
            className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75"
          />
        ) : null}
      </header>

      {element.stakeholder_relations && element.stakeholder_relations.length > 0 ? (
        <ArticleSection
          title={uniqueRelations(element.stakeholder_relations).length === 1 ? "Organization" : "Organizations"}
        >
          <dl className="grid gap-4 sm:grid-cols-2">
            <RelationInlineList
              label="Related Organizations"
              relations={element.stakeholder_relations}
              showLabel={false}
              onOpenRelation={onOpenOrg}
            />
          </dl>
        </ArticleSection>
      ) : null}

      {element.element_type === "narrative_section" &&
      orderedProfileChildren(element).length > 0 ? (
        <section className="border-t pt-6">
          <ElementTitleLinkList
            elements={orderedProfileChildren(element)}
            onOpen={(child) =>
              onSelect({ type: "element", goal, objective, element: child })
            }
          />
        </section>
      ) : null}

      {element.element_type !== "narrative_section" ? (
        <NarrativeSections
          sections={childNarrativeSections}
          goal={goal}
          objective={objective}
          onSelect={onSelect}
        />
      ) : null}

      {Object.entries(
        elementChildren
          .filter(
            (child) =>
              element.element_type !== "narrative_section" &&
              child.element_type !== "narrative_section"
          )
          .reduce<Record<string, StrategicPlanElement[]>>(
            (groups, child) => {
              (groups[child.element_type] ||= []).push(child);
              return groups;
            },
            {}
          )
      ).map(([childType, children]) => (
        <ArticleSection
          key={childType}
          title={
            children.length > 1
              ? elementGroupLabel(children, childType, childType.replace(/_/g, " "))
              : elementTypeLabel(children[0])
          }
        >
          {children.length > 1 ? (
            <BulletList
              items={children}
              render={(child) => (
                <>
                  <button
                    type="button"
                    className="text-left decoration-1 underline-offset-4 hover:underline"
                    onClick={() => onSelect({ type: "element", goal, objective, element: child })}
                  >
                    {elementTitle(child)}
                  </button>
                  {child.description && child.description !== child.title ? (
                    <p className="mt-1 text-muted-foreground">{child.description}</p>
                  ) : null}
                </>
              )}
            />
          ) : (
            <div className="rounded-lg border border-border px-3.5 py-3">
              <button
                type="button"
                className="block text-left text-sm font-semibold leading-6 text-foreground decoration-1 underline-offset-4 hover:underline"
                onClick={() => onSelect({ type: "element", goal, objective, element: children[0] })}
              >
                {elementTitle(children[0])}
              </button>
              {children[0].description && children[0].description !== children[0].title ? (
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{children[0].description}</p>
              ) : null}
            </div>
          )}
        </ArticleSection>
      ))}

      <MeasureRowIndicatorSection
        rows={elementMeasureRows}
        goal={goal}
        objective={objective}
        onSelect={onSelect}
      />
    </>
  );
}

function MeasureArticle({
  selection,
}: {
  selection: Extract<ArticleSelection, { type: "measure" }>;
}) {
  const { measure, goal, objective, element } = selection;
  // An agency_label that names an org in scope is the owning office and
  // renders as the org pill; otherwise it's the plan's own kind tag (NSF
  // "Indicator" / "Performance Goal") and renders as plain Type text.
  const relationPool = [
    ...(element?.stakeholder_relations || []),
    ...(objective ? stakeholderRelationsForObjective(objective) : []),
    ...((goal?.stakeholder_relations as PlanElementStakeholderRelation[] | undefined) || []),
  ];
  const owningOfficeRelation = measure.agency_label
    ? relationPool.find(
        (relation) =>
          (relation.mention_text || "").toLowerCase() === measure.agency_label!.toLowerCase() ||
          (relation.stakeholder?.abbreviation || "").toLowerCase() ===
            measure.agency_label!.toLowerCase()
      )
    : undefined;

  return (
    <>
      <header>
        <ArticleHeaderTopRow page={measure.source_page}>
          <Badge variant="outline">{measuresAreCalledMeasures([measure]) ? "Measure" : "Indicator"}</Badge>
        </ArticleHeaderTopRow>
        <h1 className="mt-5 font-manuka text-5xl font-bold leading-[1.1] text-foreground">{measure.name}</h1>
        {displayIndicatorType(measure.indicator_type) ? (
          <ArticleHeaderMeta>
            <Badge variant="secondary">{displayIndicatorType(measure.indicator_type)}</Badge>
          </ArticleHeaderMeta>
        ) : null}
        {measure.description && measure.description !== measure.name ? (
          <TruncatedNarrative
            text={measure.description}
            truncate
            className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75"
          />
        ) : null}
      </header>

      {(measure.measurement_instances || []).length > 0 ? (
        // Charted baselines/targets get the trend card — headerless, the
        // card speaks for itself; sparser data keeps the labeled bar chart.
        hasChartableMeasureTrend(measure) ? (
          <section className="border-t pt-6">
            <MeasureTrendCard measure={measure} showHeader={false} />
          </section>
        ) : (
          <ArticleSection
            title={
              (measure.measurement_instances || []).some(
                (instance) => instance.actual_value || instance.baseline_value
              )
                ? "Performance"
                : "Targets"
            }
          >
            <MeasureTargets measure={measure} />
          </ArticleSection>
        )
      ) : null}

      {measure.historical_trends ? (
        <ArticleSection title="Historical Trends">
          {/* Body sans — serif is reserved for the lead description and
              mission/vision statements. */}
          <TruncatedNarrative
            text={measure.historical_trends}
            truncate
            className="text-sm leading-[26px] text-foreground"
          />
        </ArticleSection>
      ) : null}

      {measure.rationale ? (
        <ArticleSection title="Rationale">
          <TruncatedNarrative
            text={measure.rationale}
            truncate
            className="text-sm leading-[26px] text-foreground"
          />
        </ArticleSection>
      ) : null}

      <ArticleSection title="Context">
        {/* Stacked definition rows: labels form a left column, values a
            right column. */}
        <dl className="divide-y divide-border border-t-2 border-foreground [&>div]:py-2.5">
          {objective ? (
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
              <dt className="mt-[2px] text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Objective</dt>
              <dd className="text-[13px] leading-6 text-foreground">{objective.number} {objective.title}</dd>
            </div>
          ) : null}
          {element ? (
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
              <dt className="mt-[2px] text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                {elementDisplayLabel(element)}
              </dt>
              <dd className="text-[13px] leading-6 text-foreground">{element.number} {elementTitle(element)}</dd>
            </div>
          ) : null}
          {measure.agency_label ? (
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
              <dt className="mt-[2px] text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                {owningOfficeRelation ? "Owner" : "Type"}
              </dt>
              <dd className="text-[13px] leading-6 text-foreground">
                {owningOfficeRelation ? (
                  <TooltipProvider delayDuration={150}>
                    <RelationPill relation={owningOfficeRelation} />
                  </TooltipProvider>
                ) : (
                  measure.agency_label
                )}
              </dd>
            </div>
          ) : null}
          {measure.data_source ? (
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
              <dt className="mt-[2px] text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Data Source</dt>
              <dd className="text-[13px] leading-6 text-foreground">{measure.data_source}</dd>
            </div>
          ) : null}
          {measure.target_setting_method ? (
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
              <dt className="mt-[2px] text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Target Setting</dt>
              <dd className="text-[13px] leading-6 text-foreground">{measure.target_setting_method}</dd>
            </div>
          ) : null}
        </dl>
      </ArticleSection>
    </>
  );
}

// The plan page's org roster: clickable pills sorted by how many plan
// elements each org touches, clamped to two measured rows with an inline
// "N more…" expand.
function OrgPillCloud({
  entries,
  onSelect,
}: {
  entries: OrgEntry[];
  onSelect: (selection: ArticleSelection) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { listRef, visibleCount } = useTwoRowPillClamp(entries.length, expanded);
  const measuring = !expanded && visibleCount === null;
  const visible =
    expanded || measuring ? entries : entries.slice(0, visibleCount ?? entries.length);
  const hidden = entries.length - visible.length;
  const showToggle = expanded || measuring || hidden > 0;
  return (
    <div
      ref={(node) => {
        listRef.current = node;
      }}
      className="relative flex flex-wrap items-center gap-1.5"
    >
      {visible.map((entry) => (
        <button
          key={entry.key}
          type="button"
          data-pill
          className="rounded-full border border-border bg-background px-2 py-0 text-xs font-medium leading-5 text-foreground transition-colors hover:border-muted-foreground/50"
          onClick={() => onSelect({ type: "org", org: entry })}
        >
          {entry.displayName}
          {entry.refs.length > 0 ? (
            <span className="ml-1 text-[11px] text-muted-foreground">{entry.refs.length}</span>
          ) : null}
        </button>
      ))}
      {showToggle ? (
        <button
          type="button"
          data-more
          className="whitespace-nowrap text-xs font-medium text-muted-foreground decoration-1 underline-offset-4 hover:underline"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Less" : `${measuring ? entries.length : hidden} more…`}
        </button>
      ) : null}
    </div>
  );
}

// Packed bubble chart of the plan's stakeholders, sized by how many
// elements each touches — the shared ObjectiveBubbleChart restyled to the
// grayscale system. Bubbles click through to organization pages; a
// source-declared roster without element connections remains addressable but
// does not produce an empty chart.
const ORG_BUBBLE_THEME = {
  // White bubbles with taupe-400 strokes on the muted card surface
  // (bg-muted/60 flattened over the taupe-100 page).
  bubble: "#ffffff",
  highlight: "#09090b",
  stroke: "#aba09c",
  ring: "transparent",
  ringFill: "#ece9e9",
  textOnBubble: "#09090b",
  textOnHighlight: "#ffffff",
  background: "transparent",
  cardBackground: "#fbfaf9",
  cardBorder: "#e4e4e7",
  text: "#09090b",
  mutedText: "#71717a",
  tooltipBackground: "#ffffff",
  tooltipText: "#09090b",
  useTexture: false,
};

function OrgBubbleChart({
  entries,
  onSelect,
}: {
  entries: OrgEntry[];
  onSelect: (selection: ArticleSelection) => void;
}) {
  const [view, setView] = useState<"chart" | "list">("chart");
  // Distinct plan elements referenced across all orgs — the header sentence.
  const referencedElementCount = connectedPlanContentCount(entries);
  if (entries.length === 0 || referencedElementCount === 0) return null;
  return (
    <div className="mx-[min(0px,calc((100%-100cqw)/2))] mt-6 border-t pt-6">
      {/* Header row aligns with the top nav: title at the search box's left
          edge, toggle pinned right with View source. */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-6 sm:px-10">
        {/* Same voice as the goal descriptions on the plan homepage; only the
            numbers step up to bold foreground. */}
        <h3 className="text-sm font-normal leading-5 text-muted-foreground">
          <span className="text-base font-semibold text-foreground">{entries.length.toLocaleString()}</span>{" "}
          organization{entries.length === 1 ? "" : "s"} involved in
          <br />
          <span className="text-base font-semibold text-foreground">{referencedElementCount.toLocaleString()}</span>{" "}
          major element{referencedElementCount === 1 ? "" : "s"}
        </h3>
        <ToggleGroup
          type="single"
          size="sm"
          value={view}
          onValueChange={(value) => {
            if (value === "chart" || value === "list") setView(value);
          }}
          className="shrink-0"
        >
          <ToggleGroupItem value="list" aria-label="List view" className="h-7 px-2.5 text-xs hover:text-foreground">
            List
          </ToggleGroupItem>
          <ToggleGroupItem value="chart" aria-label="Chart view" className="h-7 px-2.5 text-xs hover:text-foreground">
            Chart
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {/* The chart stays mounted while List shows — its enter animation plays
          on first scroll into view only, not again on toggling back. */}
      <div className={cn("-mt-10", view !== "chart" && "hidden")}>
        <BubbleChart<OrgEntry>
          data={entries}
          animate
          ariaLabel="Organizations sized by number of related plan elements"
          getId={(entry) => entry.key}
          getLabel={(entry) => entry.displayName}
          getValue={(entry) => Math.max(entry.refs.length, 1)}
          getFiscalYear={() => undefined}
          showStats={false}
          showLegend={false}
          topLabelCount={Infinity}
          minimumLabelRadius={20}
          bubblePadding={4}
          onBubbleClick={(entry) => onSelect({ type: "org", org: entry })}
          formatValue={(value) => value.toLocaleString()}
          theme={ORG_BUBBLE_THEME}
          itemSingularLabel="organization"
          itemPluralLabel="organizations"
          valueLabel="Elements"
          countDescription="Tied to this plan"
          totalDescription="Across goals, objectives, and elements"
          tooltipSubtitle={(entry) => {
            const count = Math.max(entry.refs.length, 1);
            return `${count.toLocaleString()} element${count === 1 ? "" : "s"}`;
          }}
        />
      </div>
      {view === "list" ? (
        <div className="mx-6 mt-5 border-t-2 border-t-foreground sm:mx-10">
        <div className="grid gap-x-8 gap-y-0 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              className="flex items-baseline justify-between gap-2 border-b border-b-border px-1.5 py-1.5 text-left transition-colors hover:bg-muted/60"
              onClick={() => onSelect({ type: "org", org: entry })}
            >
              <span className="min-w-0 truncate text-sm font-medium leading-6 text-foreground">
                {entry.displayName}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {entry.refs.length > 0 ? entry.refs.length : "—"}
              </span>
            </button>
          ))}
        </div>
        </div>
      ) : null}
    </div>
  );
}

// Searchable table of every plan element that references the org — the
// launch-pad view. Columns come from what relations reliably carry: the
// element, its chapter/goal home, the plan's word for the relationship,
// and the source page (clickable into the PDF).
type OrgReferenceRow = OrgElementRef & { via?: string };

function OrgReferenceTable({
  entry,
  refs,
  onSelect,
}: {
  entry: OrgEntry;
  refs: OrgReferenceRow[];
  onSelect: (selection: ArticleSelection) => void;
}) {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const query = parseSearchScalar(searchParams, "reference_q");
  if (refs.length === 0) return null;
  const identity = new Set(
    [entry.displayName, entry.fullName, entry.abbreviation]
      .filter(Boolean)
      .map((value) => normalized(value))
  );
  const roleLabel = (ref: OrgElementRef) => {
    if (ref.agencyLabel && !identity.has(normalized(ref.agencyLabel))) {
      return ref.agencyLabel;
    }
    if (!ref.role) return "";
    return ref.role.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
  };
  const goalLabel = (ref: OrgElementRef) =>
    ref.goal ? `${goalTierLabel(ref.goal)} ${cleanGoalNumber(ref.goal.number)}`.trim() : "Plan";
  // A quote is worth expanding only when it says more than the row already does.
  const evidenceFor = (ref: OrgReferenceRow) => {
    const evidence = (ref.evidence || "").trim();
    if (evidence.length < 4) return undefined;
    if (normalized(evidence) === normalized(ref.title)) return undefined;
    if (identity.has(normalized(evidence))) return undefined;
    return evidence;
  };
  const normalizedQuery = query.trim().toLowerCase();
  const rows = normalizedQuery
    ? refs.filter((ref) =>
        [ref.kind, ref.title, goalLabel(ref), roleLabel(ref), ref.via || "", evidenceFor(ref) || ""]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery)
      )
    : refs;
  return (
    <section className="mx-[min(0px,calc((100%-100cqw+5rem)/2))] mt-4 border-t pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">
          References
        </h2>
        <div className="relative w-56">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) =>
              updateSearchParams(
                { reference_q: event.target.value },
                { replace: true }
              )
            }
            placeholder={`Search ${refs.length} references`}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-t-2 border-foreground text-left text-[13px] leading-6">
          <thead>
            <tr className="border-b border-border">
              <th className="w-64 py-2 pr-3 text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Element</th>
              <th className="py-2 pr-3 text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Reference</th>
              <th className="py-2 pr-3 text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Role</th>
              <th className="py-2 text-right text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">Page</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((ref) => {
              const evidence = evidenceFor(ref);
              return (
                <tr key={ref.refKey}>
                  <td className="py-2.5 pr-3 align-top">
                    <span className="block w-36 text-[11px] font-medium leading-4 text-muted-foreground">
                      {goalLabel(ref)}
                      {ref.kind ? " · " : ""}
                      {ref.kind}
                      {ref.via ? ` · via ${ref.via}` : ""}
                    </span>
                  </td>
                  <td className="w-full py-2.5 pr-3 align-top">
                    <button
                      type="button"
                      className="text-left font-medium leading-5 text-foreground decoration-1 underline-offset-4 hover:underline"
                      onClick={() => onSelect(ref.selection)}
                    >
                      {ref.title}
                    </button>
                    {evidence ? (
                      <p className="mt-0.5 font-serif text-sm font-medium italic leading-6 text-foreground/75">
                        “{evidence}”
                      </p>
                    ) : null}
                  </td>
                  <td className="min-w-[9rem] py-2.5 pr-3 align-top">
                    <span className="whitespace-nowrap text-[11px] font-medium text-muted-foreground">
                      {roleLabel(ref)}
                    </span>
                  </td>
                  <td className="py-2.5 text-right align-top">
                    <SourcePagePill
                      documentId={ref.documentId}
                      page={ref.page}
                      title={`${ref.kind || "Reference"} source`}
                    />
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-4 text-sm text-muted-foreground">
                  No references match "{query.trim()}".
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type OrgOutlineRow = {
  key: string | number;
  title: string;
  icon: typeof BarChart3;
  onOpen: () => void;
};

// Prong-outline row list under a group banner — measures, actions, or any
// other element rows an org is tied to.
function OrgOutline({ rows }: { rows: OrgOutlineRow[] }) {
  return (
    <div className="relative space-y-0.5 pl-8 pt-3">
      {/* bridge the gap between the banner above and the first prong */}
      <span aria-hidden="true" className="absolute left-[14px] top-0 h-3.5 w-px bg-border" />
      {rows.map((row, index) => {
        const Icon = row.icon;
        return (
          <div key={row.key} className="relative">
            {index < rows.length - 1 ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-[18px] -bottom-0.5 top-0 w-px bg-border"
              />
            ) : null}
            <ThreadConnector />
            <button
              type="button"
              className="block w-full rounded-sm px-1.5 py-1 text-left transition-colors hover:bg-muted/60"
              onClick={row.onOpen}
            >
              <span className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2">
                <Icon className="mt-[3px] h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 text-[13px] leading-5 text-foreground">
                  {row.title}
                </span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function OrgMeasureOutline({
  rows,
  onOpen,
}: {
  rows: { measure: Measure }[];
  onOpen: (row: { measure: Measure }) => void;
}) {
  const isMilestone = (row: { measure: Measure }) =>
    (row.measure.indicator_type || "").toLowerCase() === "milestone";
  const ordered = [...rows.filter((row) => !isMilestone(row)), ...rows.filter(isMilestone)];
  return (
    <OrgOutline
      rows={ordered.map((row) => ({
        key: row.measure.id,
        title: row.measure.name,
        icon: isMilestone(row) ? CircleCheck : BarChart3,
        onOpen: () => onOpen(row),
      }))}
    />
  );
}

function OrgArticle({
  entry,
  orgIndex,
  goals,
  hierarchy,
  onSelect,
}: {
  entry: OrgEntry;
  orgIndex: Map<string, OrgEntry>;
  goals: Goal[];
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const roster = entry.rosterRelation;
  const parent = entry.parentKey ? orgIndex.get(entry.parentKey) : undefined;
  const children = entry.childKeys
    .map((key) => orgIndex.get(key))
    .filter((child): child is OrgEntry => Boolean(child));
  const fullName = entry.fullName || entry.displayName;

  // Direct references only; sub-component activity lives on each child's own
  // page (their pills below carry reference counts).
  const effectiveRefs: OrgReferenceRow[] = entry.refs;

  // Coverage: how much of the plan this org touches.
  const goalsTouched = new Set(
    effectiveRefs.flatMap((ref) => {
      if (!ref.goal) return [];
      const topLevelGoal = topLevelGoalForGoal(hierarchy, ref.goal);
      return topLevelGoal ? [topLevelGoal.id] : [];
    })
  );
  const objectivesTouched = new Set(
    effectiveRefs
      .map((ref) => ("objective" in ref.selection ? ref.selection.objective?.id : undefined))
      .filter((id): id is number => id != null)
  );
  const totalObjectives = goals.reduce((sum, goal) => sum + goal.objectives.length, 0);
  const totalMeasures = new Set(
    goals.flatMap((goal) => measureRowsForGoal(goal).map((row) => row.measure.id))
  ).size;

  // Accountability: measures on the elements this org is assigned to —
  // what success looks like for this org.
  const measureRows: { measure: Measure; goal?: Goal; objective?: Objective; element?: StrategicPlanElement }[] = [];
  const seenMeasures = new Set<number>();
  for (const ref of effectiveRefs) {
    const selection = ref.selection;
    let measures: Measure[] = [];
    let context: { goal?: Goal; objective?: Objective; element?: StrategicPlanElement } = {};
    if (selection.type === "objective") {
      measures = selection.objective.measures || [];
      context = { goal: selection.goal, objective: selection.objective };
    } else if (selection.type === "strategy" || selection.type === "element") {
      measures = selection.element.measures || [];
      context = { goal: selection.goal, objective: selection.objective, element: selection.element };
    }
    for (const measure of measures) {
      if (seenMeasures.has(measure.id)) continue;
      seenMeasures.add(measure.id);
      measureRows.push({ measure, ...context });
    }
  }

  // Fallback accountability: a plan with no indicators still assigns work.
  // When the org has no measures, its referenced elements (e.g. Recommended
  // Policy Actions) get the same grouped treatment instead.
  const actionRefs: { ref: OrgElementRef; element: StrategicPlanElement; goal?: Goal; objective?: Objective }[] = [];
  if (measureRows.length === 0) {
    const seenElements = new Set<number>();
    for (const ref of effectiveRefs) {
      const selection = ref.selection;
      if (selection.type !== "strategy" && selection.type !== "element") continue;
      if (seenElements.has(selection.element.id)) continue;
      seenElements.add(selection.element.id);
      actionRefs.push({
        ref,
        element: selection.element,
        goal: selection.goal,
        objective: selection.objective,
      });
    }
  }
  const actionLabels = new Set(
    actionRefs.map((row) => row.element.agency_label).filter(Boolean)
  );
  const actionHeading =
    actionLabels.size === 1 ? pluralizeLabel([...actionLabels][0]!) : "Plan Elements";
  const totalActions = new Set(
    goals
      .flatMap((goal) => [
        ...(goal.plan_elements || []),
        ...goal.objectives.flatMap((objective) => objective.plan_elements || []),
      ])
      .filter((element) => element.element_type === "sub_objective")
      .map((element) => element.id)
  ).size;

  return (
    <>
      <header>
        <ArticleHeaderTopRow
          page={roster?.source_page || entry.relations[0]?.source_page || undefined}
        >
          <Badge variant="outline">Organization</Badge>
        </ArticleHeaderTopRow>
        <h1 className="mt-5 font-manuka text-5xl font-bold leading-[1.1] text-foreground">{fullName}</h1>
        {(entry.abbreviation && entry.abbreviation !== fullName) || parent ? (
          <ArticleHeaderMeta>
            {entry.abbreviation && entry.abbreviation !== fullName ? (
              <Badge variant="secondary">{entry.abbreviation}</Badge>
            ) : null}
            {parent ? (
              <button
                type="button"
                className="rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:border-muted-foreground/50"
                onClick={() => onSelect({ type: "org", org: parent })}
              >
                Part of {parent.fullName || parent.displayName}
              </button>
            ) : null}
          </ArticleHeaderMeta>
        ) : null}
        {roster?.contribution ? (
          <div className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75">
            <NarrativeParagraphs text={roster.contribution} />
          </div>
        ) : entry.stakeholder?.description ? (
          <div className="mt-4 font-serif text-lg font-medium italic leading-8 text-foreground/75">
            <NarrativeParagraphs text={entry.stakeholder.description} />
          </div>
        ) : null}
        {roster?.evidence_text ? (
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{roster.evidence_text}</p>
        ) : null}
      </header>

      {effectiveRefs.length > 0 ? (
        <section className="border-t">
          <dl
            className={cn(
              "grid gap-4 divide-x divide-border text-sm [&>div]:py-4 [&>div:not(:first-child)]:pl-4",
              measureRows.length > 0 || actionRefs.length > 0
                ? "grid-cols-2 md:grid-cols-4"
                : "sm:grid-cols-3"
            )}
          >
            <div>
              <dt className="text-foreground/80">References</dt>
              <dd className="mt-0.5 font-compressed text-4xl font-bold">{effectiveRefs.length}</dd>
            </div>
            {hierarchy.topLevelGoals.length > 0 ? (
              <div>
                <dt className="text-foreground/80">
                  {pluralizeLabel(goalTierLabel(hierarchy.topLevelGoals[0]))}
                </dt>
                <dd className="mt-0.5 font-compressed text-4xl font-bold">
                  {goalsTouched.size}
                  <span className="font-sans text-sm font-medium text-muted-foreground">
                    {" "}of {hierarchy.topLevelGoals.length}
                  </span>
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-foreground/80">Objectives</dt>
              <dd className="mt-0.5 font-compressed text-4xl font-bold">
                {objectivesTouched.size}
                <span className="font-sans text-sm font-medium text-muted-foreground"> of {totalObjectives}</span>
              </dd>
            </div>
            {measureRows.length > 0 ? (
              <div>
                <dt className="text-foreground/80">
                  {indicatorHeading(measureRows.map((row) => row.measure))}
                </dt>
                <dd className="mt-0.5 font-compressed text-4xl font-bold">
                  {measureRows.length}
                  {totalMeasures > 0 ? (
                    <span className="font-sans text-sm font-medium text-muted-foreground"> of {totalMeasures}</span>
                  ) : null}
                </dd>
              </div>
            ) : actionRefs.length > 0 ? (
              <div>
                <dt className="text-foreground/80">
                  {statTileLabel(
                    actionHeading,
                    subObjectiveNoun(actionRefs.map((row) => row.element))
                  )}
                </dt>
                <dd className="mt-0.5 font-compressed text-4xl font-bold">
                  {actionRefs.length}
                  {totalActions > 0 ? (
                    <span className="font-sans text-sm font-medium text-muted-foreground"> of {totalActions}</span>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      ) : null}

      {children.length > 0 ? (
        <ArticleSection title={children.length === 1 ? "Sub-Component" : "Sub-Components"}>
          <div className="flex flex-wrap items-center gap-1.5">
            {children.map((child) => (
              <button
                key={child.key}
                type="button"
                className="rounded-full border border-border bg-background px-2 py-0 text-[11px] font-medium leading-5 text-foreground transition-colors hover:border-muted-foreground/50"
                onClick={() => onSelect({ type: "org", org: child })}
              >
                {child.displayName}
                {child.refs.length > 0 ? (
                  <span className="ml-1 text-muted-foreground">{child.refs.length}</span>
                ) : null}
              </button>
            ))}
          </div>
        </ArticleSection>
      ) : null}

      {measureRows.length > 0 ? (
        (() => {
          // Group measures by the plan element they hang off; each group is
          // headed by its locator + clickable title (References-row style).
          type MeasureGroup = {
            key: string;
            locator: string;
            title: string;
            selection: ArticleSelection;
            rows: typeof measureRows;
          };
          const groups: MeasureGroup[] = [];
          for (const row of measureRows) {
            const key = row.element ? `element-${row.element.id}` : `objective-${row.objective?.id}`;
            let group = groups.find((candidate) => candidate.key === key);
            if (!group) {
              const goalTitle = row.goal?.title
                ? row.goal.title.length > 44
                  ? `${row.goal.title.slice(0, 43).trimEnd()}…`
                  : row.goal.title
                : "";
              const goalPart = row.goal
                ? `${goalTierLabel(row.goal)} ${cleanGoalNumber(row.goal.number)}`.trim() +
                  (goalTitle ? `: ${goalTitle}` : "")
                : "Plan";
              const kind = row.element
                ? row.element.element_type === "sub_objective"
                  ? subObjectiveRefLabel(row.element)
                  : elementDisplayLabel(row.element)
                : `Objective ${row.objective?.number || ""}`.trim();
              group = {
                key,
                locator: `${goalPart} · ${kind}`,
                title: row.element ? elementTitle(row.element) : row.objective?.title || "",
                selection: row.element
                  ? row.objective && row.goal
                    ? row.element.element_type === "sub_objective"
                      ? { type: "strategy", goal: row.goal, objective: row.objective, element: row.element }
                      : { type: "element", goal: row.goal, objective: row.objective, element: row.element }
                    : { type: "element", goal: row.goal, objective: row.objective, element: row.element }
                  : { type: "objective", goal: row.goal!, objective: row.objective! },
                rows: [],
              };
              groups.push(group);
            }
            group.rows.push(row);
          }
          const hasCharts = measureRows.some(
            (row) => hasChartableMeasureTrend(row.measure)
          );
          const openMeasure = (row: (typeof measureRows)[number]) =>
            onSelect({
              type: "measure",
              goal: row.goal,
              objective: row.objective,
              element: row.element,
              measure: row.measure,
            });
          const groupHeader = (group: MeasureGroup, view: "list" | "charts") => (
<div
              className="rounded-lg border border-border px-[13px] py-2.5"
            >
              <button
                type="button"
                className="block min-w-0 text-left text-sm font-semibold leading-5 text-foreground decoration-1 underline-offset-4 hover:underline"
                onClick={() => onSelect(group.selection)}
              >
                {group.title}
              </button>
              <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                {group.locator}
              </div>
            </div>
          );
          const renderGroups = (view: "list" | "charts") => (
            <div className={view === "charts" ? "space-y-6" : undefined}>
              {groups.map((group) => {
                const chartRows = group.rows.filter(
                  (row) => hasChartableMeasureTrend(row.measure)
                );
                const unchartedRows = group.rows.filter(
                  (row) => !hasChartableMeasureTrend(row.measure)
                );
                return (
                  <div
                    key={group.key}
                    className={view === "list" ? "mt-6 first:mt-0" : undefined}
                  >
                    {groupHeader(group, view)}
                    <div className={view === "list" ? undefined : "mt-3"}>
                      {view === "list" ? (
                        <OrgMeasureOutline rows={group.rows} onOpen={openMeasure} />
                      ) : (
                        <>
                          <div className="flex flex-col gap-4">
                            {chartRows.map((row) => (
                              <MeasureTrendCard
                                key={row.measure.id}
                                measure={row.measure}
                                onOpen={() => openMeasure(row)}
                              />
                            ))}
                          </div>
                          {unchartedRows.length > 0 ? (
                            <div className="mt-4">
                              <IndicatorGroups
                                items={unchartedRows}
                                getMeasure={(row) => row.measure}
                                render={(row) => (
                                  <IndicatorContent measure={row.measure} onOpen={() => openMeasure(row)} />
                                )}
                              />
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
          return (
            <div className="mt-4">
              <IndicatorSection
                title={indicatorHeading(measureRows.map((row) => row.measure))}
                hasCharts={hasCharts}
                list={renderGroups("list")}
                charts={renderGroups("charts")}
              />
            </div>
          );
        })()
      ) : actionRefs.length > 0 ? (
        (() => {
          // Same grouped treatment as measures, keyed by objective: banner
          // header + prong outline of the org's assigned actions.
          type ActionGroup = {
            key: string;
            locator: string;
            title: string;
            selection: ArticleSelection | null;
            rows: typeof actionRefs;
          };
          const groups: ActionGroup[] = [];
          for (const row of actionRefs) {
            const key = row.objective
              ? `objective-${row.objective.id}`
              : row.goal
                ? `goal-${row.goal.id}`
                : "plan";
            let group = groups.find((candidate) => candidate.key === key);
            if (!group) {
              const goalTitle = row.goal?.title
                ? row.goal.title.length > 44
                  ? `${row.goal.title.slice(0, 43).trimEnd()}…`
                  : row.goal.title
                : "";
              const goalPart = row.goal
                ? `${goalTierLabel(row.goal)} ${cleanGoalNumber(row.goal.number)}`.trim() +
                  (goalTitle ? `: ${goalTitle}` : "")
                : "Plan";
              group = {
                key,
                locator: row.objective
                  ? `${goalPart} · Objective ${row.objective.number || ""}`.trim()
                  : goalPart,
                title: row.objective?.title || row.goal?.title || "Plan",
                selection:
                  row.objective && row.goal
                    ? { type: "objective", goal: row.goal, objective: row.objective }
                    : row.goal
                      ? { type: "goal", goal: row.goal }
                      : null,
                rows: [],
              };
              groups.push(group);
            }
            group.rows.push(row);
          }
          groups.sort((a, b) =>
            a.locator.localeCompare(b.locator, undefined, { numeric: true })
          );
          return (
            <div className="mt-4">
              <IndicatorSection
                title={actionHeading}
                hasCharts={false}
                list={
                  <div>
                    {groups.map((group) => (
                      <div key={group.key} className="mt-6 first:mt-0">
                        <div className="rounded-lg border border-border px-[13px] py-2.5">
                          {group.selection ? (
                            <button
                              type="button"
                              className="block min-w-0 text-left text-sm font-semibold leading-5 text-foreground decoration-1 underline-offset-4 hover:underline"
                              onClick={() => onSelect(group.selection!)}
                            >
                              {group.title}
                            </button>
                          ) : (
                            <p className="min-w-0 text-sm font-semibold leading-5 text-foreground">
                              {group.title}
                            </p>
                          )}
                          <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                            {group.locator}
                          </div>
                        </div>
                        <OrgOutline
                          rows={group.rows.map((row) => ({
                            key: row.element.id,
                            title: elementTitle(row.element),
                            icon: ListChecks,
                            onOpen: () => onSelect(row.ref.selection),
                          }))}
                        />
                      </div>
                    ))}
                  </div>
                }
                charts={null}
              />
            </div>
          );
        })()
      ) : null}

      <OrgReferenceTable entry={entry} refs={effectiveRefs} onSelect={onSelect} />
    </>
  );
}

// On the Dashboard tab the strategy tree acts as a filter, not navigation:
// a selection scopes the modules to its related measures and fills the
// filter controls (no breadcrumb). Plan selection = unfiltered.
function dashboardScopeForSelection(
  selection: ArticleSelection,
  analytics: PlanMeasureAnalytics,
  hierarchy: GoalHierarchy
): DashboardScope | null {
  if (selection.type === "plan") return null;

  const collect = (match: (entry: PlanMeasureAnalytics["measures"][number]) => boolean) =>
    new Set(
      analytics.measures.filter(match).map((entry) => entry.measure.id)
    ) as ReadonlySet<number>;

  if (selection.type === "goal") {
    const goal = selection.goal;
    const number = goalDisplayNumber(goal);
    const goalIds = new Set(
      descendantGoalsForGoal(hierarchy, goal).map((candidate) => candidate.id)
    );
    return {
      label: number ? `${goalDisplayReference(goal)} · ${goal.title}` : goal.title,
      measureIds: collect((entry) => entry.goal != null && goalIds.has(entry.goal.id)),
    };
  }
  if (selection.type === "objective") {
    const objective = selection.objective;
    const attachedGoalIds = descendantGoalIdsForObjective(hierarchy, objective);
    return {
      label: [objective.number, objective.title].filter(Boolean).join(" "),
      measureIds: collect(
        (entry) =>
          entry.objective?.id === objective.id ||
          (entry.goal != null && attachedGoalIds.has(entry.goal.id))
      ),
    };
  }
  if (selection.type === "strategy" || selection.type === "element") {
    const element = selection.element;
    const attachedGoalIds = descendantGoalIdsForElement(hierarchy, element);
    return {
      label: element.title || element.agency_label || element.element_type.replace(/_/g, " "),
      measureIds: collect(
        (entry) =>
          entry.element != null &&
          (entry.element.id === element.id || entry.element.parent_element_id === element.id) ||
          (entry.goal != null && attachedGoalIds.has(entry.goal.id))
      ),
    };
  }
  if (selection.type === "measure") {
    return {
      label: selection.measure.name,
      measureIds: new Set([selection.measure.id]),
    };
  }
  // Stakeholder filter: a measure shows when this organization is among its
  // nearest stakeholder neighbors in the hierarchy.
  return {
    label: selection.org.displayName,
    measureIds: collect((entry) => nearestStakeholderKeys(entry).has(selection.org.key)),
  };
}

function dashboardElementKeyForSelection(selection: ArticleSelection): string | null {
  if (selection.type === "goal") return `goal-${selection.goal.id}`;
  if (selection.type === "objective") return `objective-${selection.objective.id}`;
  if (selection.type === "strategy" || selection.type === "element") {
    return `element-${selection.element.id}`;
  }
  if (selection.type === "measure") {
    if (selection.element) return `element-${selection.element.id}`;
    if (selection.objective) return `objective-${selection.objective.id}`;
    if (selection.goal) return `goal-${selection.goal.id}`;
  }
  return null;
}

function filterPatchForSelection(
  tab: TreasuryContentTab,
  selection: ArticleSelection
): SearchParamPatch {
  if (tab === "dashboard") {
    if (selection.type === "plan") return { priority: null, org: null };
    if (selection.type === "org") return { org: selection.org.key };
    const priority = dashboardElementKeyForSelection(selection);
    return priority ? { priority } : {};
  }
  if (tab === "wins") {
    if (selection.type === "plan") return { priority: null };
    const priority = dashboardElementKeyForSelection(selection);
    return priority ? { priority } : {};
  }
  return {};
}

function connectionPriorityScopeForSelection(
  selection: ArticleSelection
): ConnectionPriorityScope | null {
  if (selection.type === "goal") return { goalId: selection.goal.id };
  if (selection.type === "objective") {
    return { goalId: selection.goal.id, objectiveId: selection.objective.id };
  }
  if (selection.type === "strategy" || selection.type === "element") {
    if (selection.objective) {
      return { goalId: selection.goal?.id, objectiveId: selection.objective.id };
    }
    return selection.goal ? { goalId: selection.goal.id } : null;
  }
  if (selection.type === "measure") {
    if (selection.objective) {
      return { goalId: selection.goal?.id, objectiveId: selection.objective.id };
    }
    return selection.goal ? { goalId: selection.goal.id } : null;
  }
  return null;
}

function measureSetsIntersect(
  first: ReadonlySet<number> | undefined,
  second: ReadonlySet<number> | undefined
) {
  if (!first || !second) return true;
  const [smaller, larger] = first.size <= second.size ? [first, second] : [second, first];
  for (const id of smaller) {
    if (larger.has(id)) return true;
  }
  return false;
}

function ArticlePane({
  selection,
  document,
  goals,
  rootGoals,
  hierarchy,
  documentElements,
  orgIndex,
  measureAnalytics,
  connections,
  visibleTabs,
  activeTab,
  onTabChange,
  onSelect,
  searchQuery,
  setSearchQuery,
  className,
}: {
  selection: ArticleSelection;
  document: Document;
  goals: Goal[];
  rootGoals: Goal[];
  hierarchy: GoalHierarchy;
  documentElements: StrategicPlanElement[];
  orgIndex: Map<string, OrgEntry>;
  measureAnalytics: PlanMeasureAnalytics;
  connections: PlanConnectionsResponse | null;
  visibleTabs: Array<{ value: TreasuryContentTab; label: string }>;
  activeTab: TreasuryContentTab;
  onTabChange: (tab: TreasuryContentTab) => void;
  onSelect: (
    selection: ArticleSelection,
    options?: ArticleNavigationOptions
  ) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  className?: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const [sourceOpen, setSourceOpen] = useState(false);
  const dashboardElementKey = searchParams.get("priority");
  const dashboardStakeholderKey = searchParams.get("org");
  const connectionPriorityKey = dashboardElementKey;
  const connectionSourceType = parseOptionalStableSearchParam(
    searchParams,
    "source",
    CONNECTION_SOURCE_TYPES
  );
  const connectionSourceTypeOptions = useMemo(() => {
    return connectionSourceTypesForResponse(connections, connectionSourceType).map(
      (sourceType): FilterComboOption => ({
        key: sourceType,
        label: CONNECTION_SOURCE_TYPE_LABELS[sourceType],
      })
    );
  }, [connectionSourceType, connections]);
  const connectionsByGoal = !["flat", "source"].includes(
    searchParams.get("group") ?? ""
  );
  const detailParam = searchParams.get("detail");
  const detail = parsePlanProfileDetail(detailParam);
  const selectedConnectionKey =
    detail?.type === "connection" ? detail.key : null;
  const selectedMeasureId = detail?.type === "measure" ? detail.id : null;
  const measureLayout = searchParams.get("layout") === "cards" ? "cards" : "list";
  const mentionsView =
    searchParams.get("mentions") === "populations"
      ? "populations"
      : "geographies";
  const selectedWinId = detail?.type === "win" ? detail.id : null;
  const hasMalformedDetail = Boolean(detailParam && !detail);
  const setDetailParam = useCallback(
    (nextDetail: string | null) => {
      if (nextDetail) {
        updateSearchParams(
          { detail: nextDetail },
          {
            state: buildUrlDetailEntryState(
              location.state,
              "detail",
              nextDetail
            ),
          }
        );
        return;
      }
      if (!detailParam) return;
      if (isUrlDetailEntryState(location.state, "detail", detailParam)) {
        navigate(-1);
      } else {
        updateSearchParams({ detail: null }, { replace: true });
      }
    },
    [detailParam, location.state, navigate, updateSearchParams]
  );
  useEffect(() => {
    if (hasMalformedDetail) {
      setDetailParam(null);
    }
  }, [hasMalformedDetail, setDetailParam]);
  const setDashboardElementKey = (key: string | null) => {
    updateSearchParams({ priority: key });
  };
  const setDashboardStakeholderKey = (key: string | null) => {
    updateSearchParams({ org: key });
  };
  const setConnectionPriorityKey = (key: string | null) => {
    updateSearchParams({ priority: key });
  };
  const setConnectionSourceType = (sourceType: PlanConnectionSourceType | null) => {
    updateSearchParams({ source: sourceType });
  };
  // The active element's title joins the breadcrumb once its h1 scrolls away.
  const [scrolled, setScrolled] = useState(false);
  // Any org pill anywhere opens that org's page.
  const onOpenOrg = (relation: PlanElementStakeholderRelation) => {
    const entry = orgIndex.get(relationKey(relation));
    if (entry) onSelect({ type: "org", org: entry });
  };
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickyToolbarRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const toolbar = stickyToolbarRef.current;
    if (!scroller || !toolbar) return;

    const updateStickyOffset = () => {
      const height = Math.ceil(toolbar.getBoundingClientRect().height);
      scroller.style.setProperty("--plan-profile-sticky-offset", `${height}px`);
    };
    updateStickyOffset();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateStickyOffset);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);
  // A new selection is a new "page" — start it at the top instead of
  // inheriting the previous article's scroll position.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selection]);
  const corpusSearch = useCorpusSearch(activeTab === "text" ? searchQuery : "", {
    documentId: document.id,
    limit: 100,
  });
  const isSearching = Boolean(searchQuery.trim());
  const sourceReference = sourceReferenceForSelection(selection, document);
  const hasSourcePage = Boolean(sourceReference.page);
  const showBreadcrumb = selection.type !== "plan";
  const showSourceButton = activeTab === "text";
  // Dashboard has no breadcrumb — the selection fills the filter controls.
  const showContextBreadcrumb = showBreadcrumb && activeTab === "text";
  const showDashboardFilters = activeTab === "dashboard";
  const showConnectionsToolbar = activeTab === "connections";
  const showWinsFilters = activeTab === "wins";
  const winsFilters = useMemo<WinsFilters>(
    () => ({
      element: searchParams.get("priority"),
      geography: searchParams.get("geography"),
      population: searchParams.get("population"),
    }),
    [searchParams]
  );
  const setWinsFilters = (next: WinsFilters | ((current: WinsFilters) => WinsFilters)) => {
    const resolved = typeof next === "function" ? next(winsFilters) : next;
    updateSearchParams({
      priority: resolved.element,
      geography: resolved.geography,
      population: resolved.population,
    });
  };
  const [winsFilterOptions, setWinsFilterOptions] = useState<WinsFilterOptions>({
    element: [],
    geography: [],
    population: [],
  });
  const searchPlaceholder =
    activeTab === "dashboard"
      ? "Search measures"
      : activeTab === "connections"
        ? "Search connections"
        : `Search ${activeTab}`;
  const measureNoun = indicatorNoun(measureAnalytics.measures.map((entry) => entry.measure));

  // Build each filter's complete option set and the measure IDs behind every
  // option. The IDs let the two controls constrain one another without using
  // benchmark-specific labels or duplicating dashboard filtering logic.
  const dashboardFilters = useMemo(() => {
    const selectionsByKey = new Map<string, ArticleSelection>();
    const elementOptions: FilterComboOption[] = [];
    const goalGroup = "Goals";
    for (const goal of goals) {
      const key = `goal-${goal.id}`;
      const number = goalDisplayNumber(goal);
      elementOptions.push({
        key,
        group: goalGroup,
        label: number ? `${goalDisplayReference(goal)} · ${goal.title}` : goal.title,
      });
      selectionsByKey.set(key, { type: "goal", goal });
      for (const objective of goal.objectives) {
        const objectiveKey = `objective-${objective.id}`;
        elementOptions.push({
          key: objectiveKey,
          group: "Objectives",
          label: [objective.number, objective.title].filter(Boolean).join(" "),
        });
        selectionsByKey.set(objectiveKey, { type: "objective", goal, objective });
      }
    }
    const seenElements = new Set<number>();
    for (const entry of measureAnalytics.measures) {
      const element = entry.element;
      if (!element || seenElements.has(element.id)) continue;
      seenElements.add(element.id);
      const key = `element-${element.id}`;
      elementOptions.push({
        key,
        group: "Subgoal",
        label:
          element.title ||
          element.agency_label ||
          element.element_type.replace(/_/g, " "),
      });
      selectionsByKey.set(key, {
        type: "element",
        goal: entry.goal,
        objective: entry.objective,
        element,
      });
    }
    const stakeholderOptions: FilterComboOption[] = [...orgIndex.values()]
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((org) => ({ key: org.key, label: org.displayName }));

    const elementMeasureIds = new Map<string, ReadonlySet<number>>();
    for (const [key, candidate] of selectionsByKey) {
      const scope = dashboardScopeForSelection(candidate, measureAnalytics, hierarchy);
      if (scope) elementMeasureIds.set(key, scope.measureIds);
    }
    const stakeholderMeasureIds = new Map<string, ReadonlySet<number>>();
    for (const org of orgIndex.values()) {
      const scope = dashboardScopeForSelection(
        { type: "org", org },
        measureAnalytics,
        hierarchy
      );
      if (scope) stakeholderMeasureIds.set(org.key, scope.measureIds);
    }

    return {
      priorityOptions: elementOptions,
      elementOptions: elementOptions.filter(
        (option) => (elementMeasureIds.get(option.key)?.size ?? 0) > 0
      ),
      stakeholderOptions: stakeholderOptions.filter(
        (option) => (stakeholderMeasureIds.get(option.key)?.size ?? 0) > 0
      ),
      elementMeasureIds,
      stakeholderMeasureIds,
      selectionsByKey,
    };
  }, [goals, hierarchy, measureAnalytics, orgIndex]);

  const connectionPriorityOptions = useMemo(
    () =>
      dashboardFilters.priorityOptions.filter((option) => {
        if (option.key === connectionPriorityKey) return true;
        const candidate = dashboardFilters.selectionsByKey.get(option.key);
        const scope = candidate ? connectionPriorityScopeForSelection(candidate) : null;
        return Boolean(
          scope &&
            connections?.connections.some((connection) =>
              connectionMatchesPriority(connection, scope) &&
              connectionMatchesSourceType(connection, connectionSourceType)
            )
        );
      }),
    [connections, connectionPriorityKey, connectionSourceType, dashboardFilters]
  );

  const selectedElementMeasureIds = dashboardElementKey
    ? dashboardFilters.elementMeasureIds.get(dashboardElementKey)
    : undefined;
  const selectedStakeholderMeasureIds = dashboardStakeholderKey
    ? dashboardFilters.stakeholderMeasureIds.get(dashboardStakeholderKey)
    : undefined;

  // Each menu shows only options that can produce at least one result with
  // the other active filter. Keep the selected option visible defensively if
  // an external sidebar/network selection creates an empty intersection.
  const availableElementOptions = useMemo(
    () =>
      dashboardFilters.elementOptions.filter(
        (option) =>
          option.key === dashboardElementKey ||
          measureSetsIntersect(
            dashboardFilters.elementMeasureIds.get(option.key),
            selectedStakeholderMeasureIds
          )
      ),
    [dashboardElementKey, dashboardFilters, selectedStakeholderMeasureIds]
  );
  const availableStakeholderOptions = useMemo(
    () =>
      dashboardFilters.stakeholderOptions.filter(
        (option) =>
          option.key === dashboardStakeholderKey ||
          measureSetsIntersect(
            dashboardFilters.stakeholderMeasureIds.get(option.key),
            selectedElementMeasureIds
          )
      ),
    [dashboardFilters, dashboardStakeholderKey, selectedElementMeasureIds]
  );

  const dashboardScope = useMemo<DashboardScope | null>(() => {
    if (!selectedElementMeasureIds && !selectedStakeholderMeasureIds) return null;
    const measureIds = new Set<number>();
    if (selectedElementMeasureIds && selectedStakeholderMeasureIds) {
      for (const id of selectedElementMeasureIds) {
        if (selectedStakeholderMeasureIds.has(id)) measureIds.add(id);
      }
    } else {
      for (const id of selectedElementMeasureIds ?? selectedStakeholderMeasureIds ?? []) {
        measureIds.add(id);
      }
    }
    const labels = [
      dashboardElementKey
        ? dashboardFilters.elementOptions.find((option) => option.key === dashboardElementKey)?.label
        : null,
      dashboardStakeholderKey
        ? dashboardFilters.stakeholderOptions.find(
            (option) => option.key === dashboardStakeholderKey
          )?.label
        : null,
    ].filter((label): label is string => Boolean(label));
    return { label: labels.join(" + "), measureIds };
  }, [
    dashboardElementKey,
    dashboardFilters,
    dashboardStakeholderKey,
    selectedElementMeasureIds,
    selectedStakeholderMeasureIds,
  ]);

  const elementFilterValue = dashboardElementKey
    ? dashboardFilters.elementOptions.find((option) => option.key === dashboardElementKey) ?? null
    : null;
  const stakeholderFilterValue = dashboardStakeholderKey
    ? dashboardFilters.stakeholderOptions.find(
        (option) => option.key === dashboardStakeholderKey
      ) ?? null
    : null;
  const connectionPriorityValue = connectionPriorityKey
    ? connectionPriorityOptions.find((option) => option.key === connectionPriorityKey) ?? null
    : null;
  const connectionPriorityScope = connectionPriorityKey
    ? connectionPriorityScopeForSelection(
        dashboardFilters.selectionsByKey.get(connectionPriorityKey) ?? { type: "plan" }
      )
    : null;
  const connectionSourceTypeValue = connectionSourceType
    ? connectionSourceTypeOptions.find(
        (option) => option.key === connectionSourceType
      ) ?? null
    : null;
  const hasDashboardFilters = Boolean(
    searchQuery.trim() || dashboardElementKey || dashboardStakeholderKey
  );
  const hasConnectionFilters = Boolean(
    searchQuery.trim() || connectionPriorityKey || connectionSourceType
  );

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => {
        const nextTab = parseTreasuryContentTab(value);
        if (nextTab) onTabChange(nextTab);
      }}
      className={cn("flex min-h-0 flex-col bg-background", className)}
    >
      <div
        ref={scrollRef}
        data-plan-profile-scroll
        className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] [container-type:inline-size]"
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 120)}
      >
        <TabsList
          variant="line"
          className="w-full justify-start gap-3 overflow-x-auto px-4 pt-2 sm:gap-6 sm:px-10"
        >
          {visibleTabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              variant="line"
              className={cn(
                activeTab === tab.value
                  ? "!border-foreground !text-foreground"
                  : "!border-transparent !text-muted-foreground"
              )}
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div
          ref={stickyToolbarRef}
          className={cn(
            "sticky top-0 z-20 border-b bg-background pt-4",
            showContextBreadcrumb ||
              showDashboardFilters ||
              showConnectionsToolbar ||
              showWinsFilters
              ? "pb-3"
              : "pb-4"
          )}
        >
          <div className="flex flex-col items-stretch gap-3 px-6 sm:flex-row sm:items-center sm:px-10">
            <SearchInput
              className="flex-1"
              value={searchQuery}
              onValueChange={setSearchQuery}
              placeholder={searchPlaceholder}
              ariaLabel={searchPlaceholder}
            />
            {showSourceButton ? (
              <Button
                type="button"
                variant="outline"
                className="w-full shrink-0 gap-2 sm:w-auto"
                disabled={!hasSourcePage}
                onClick={() => setSourceOpen(true)}
              >
                <BookOpen className="h-4 w-4" />
                View source
              </Button>
            ) : null}
            {showConnectionsToolbar ? (
              <Button
                asChild
                variant="outline"
                className="w-full shrink-0 gap-2 sm:w-auto"
              >
                <a
                  href={documentConnectionsCsvUrl(
                    document.id,
                    searchQuery,
                    connectionSourceType
                  )}
                  download
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download
                </a>
              </Button>
            ) : showDashboardFilters || showWinsFilters ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" className="w-full shrink-0 gap-2 sm:w-auto">
                    <Download className="h-4 w-4" />
                    Download
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {/* Placeholder formats — export wiring comes later. */}
                  <DropdownMenuItem>PPTX</DropdownMenuItem>
                  <DropdownMenuItem>DOCX</DropdownMenuItem>
                  <DropdownMenuItem>Excel</DropdownMenuItem>
                  <DropdownMenuItem>CSV</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
          {showConnectionsToolbar ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 px-6 sm:px-10">
              <FilterCombobox
                placeholder="Filter by priority"
                searchPlaceholder="Search goals, objectives, subgoals…"
                triggerClassName="w-96"
                options={connectionPriorityOptions}
                value={connectionPriorityValue}
                onChange={setConnectionPriorityKey}
              />
              <FilterCombobox
                placeholder="Filter by source type"
                searchPlaceholder="Search source types…"
                triggerClassName="w-56"
                options={connectionSourceTypeOptions}
                value={connectionSourceTypeValue}
                onChange={(key) =>
                  setConnectionSourceType(key as PlanConnectionSourceType | null)
                }
              />
              {hasConnectionFilters ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 border border-background px-2 text-xs font-medium"
                  onClick={() => {
                    updateSearchParams({
                      q: null,
                      priority: null,
                      source: null,
                      detail: null,
                    });
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : showWinsFilters ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 px-6 sm:px-10">
              <FilterCombobox
                placeholder="Filter by priority"
                searchPlaceholder="Search goals, objectives, subgoals…"
                triggerClassName="w-96"
                options={winsFilterOptions.element}
                value={
                  winsFilterOptions.element.find(
                    (option) => option.key === winsFilters.element
                  ) ??
                  (winsFilters.element
                    ? {
                        key: winsFilters.element,
                        label:
                          dashboardScopeForSelection(selection, measureAnalytics, hierarchy)
                            ?.label ?? "Selected element",
                      }
                    : null)
                }
                onChange={(key) =>
                  setWinsFilters((current) => ({ ...current, element: key }))
                }
              />
              <FilterCombobox
                placeholder="Filter by geography"
                searchPlaceholder="Search geographies…"
                triggerClassName="w-48"
                options={winsFilterOptions.geography}
                value={
                  winsFilterOptions.geography.find(
                    (option) => option.key === winsFilters.geography
                  ) ?? null
                }
                onChange={(key) =>
                  setWinsFilters((current) => ({ ...current, geography: key }))
                }
              />
              <FilterCombobox
                placeholder="Filter by population"
                searchPlaceholder="Search populations…"
                triggerClassName="w-48"
                options={winsFilterOptions.population}
                value={
                  winsFilterOptions.population.find(
                    (option) => option.key === winsFilters.population
                  ) ?? null
                }
                onChange={(key) =>
                  setWinsFilters((current) => ({ ...current, population: key }))
                }
              />
              {winsFilters.element || winsFilters.geography || winsFilters.population ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 border border-background px-2 text-xs font-medium"
                  onClick={() =>
                    setWinsFilters({ element: null, geography: null, population: null })
                  }
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : showDashboardFilters ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 px-6 sm:px-10">
              <FilterCombobox
                placeholder="Filter by priority"
                searchPlaceholder="Search goals, objectives, subgoals…"
                triggerClassName="w-96"
                options={availableElementOptions}
                value={elementFilterValue}
                onChange={setDashboardElementKey}
              />
              {availableStakeholderOptions.length > 0 ? (
                <FilterCombobox
                  placeholder="Filter by organization"
                  searchPlaceholder="Search organizations…"
                  triggerClassName="w-48"
                  options={availableStakeholderOptions}
                  value={stakeholderFilterValue}
                  onChange={setDashboardStakeholderKey}
                />
              ) : null}
              {hasDashboardFilters ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 border border-background px-2 text-xs font-medium"
                  onClick={() => {
                    onSelect(
                      { type: "plan" },
                      {
                        searchPatch: {
                          q: null,
                          priority: null,
                          org: null,
                          detail: null,
                        },
                      }
                    );
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : showContextBreadcrumb ? (
            <div className="mt-4 px-6 sm:px-10">
              <ArticleBreadcrumb
                selection={selection}
                hierarchy={hierarchy}
                onSelect={onSelect}
                className="max-w-full"
                showActiveTitle={scrolled}
                orgIndex={orgIndex}
              />
            </div>
          ) : null}
        </div>

        <TabsContent value="dashboard" className="m-0">
          <PlanDashboard
            analytics={measureAnalytics}
            query={searchQuery}
            measureNoun={measureNoun}
            scope={dashboardScope}
            layout={measureLayout}
            onLayoutChange={(layout) =>
              updateSearchParams({ layout: layout === "list" ? null : layout })
            }
            selectedMeasureId={selectedMeasureId}
            onSelectedMeasureIdChange={(measureId) =>
              setDetailParam(
                measureId != null
                  ? planProfileDetailParam({ type: "measure", id: measureId })
                  : null
              )
            }
            onGoToNarrative={(entry) => {
              // Only the drawer's explicit button leaves the dashboard.
              onSelect(
                {
                  type: "measure",
                  goal: entry.goal,
                  objective: entry.objective,
                  measure: entry.measure,
                  element: entry.element,
                },
                { tab: "text", clearSearch: true }
              );
            }}
            onFilterStakeholder={(key) => {
              // Arc diagram nodes apply the same org filter as the
              // stakeholder combobox.
              const org = orgIndex.get(key);
              if (org) onSelect({ type: "org", org });
            }}
            onGoToGoalNarrative={(goal) => {
              onSelect(
                { type: "goal", goal },
                { tab: "text", clearSearch: true }
              );
            }}
            renderMeasureTrend={(measure) => (
              <MeasureTrendCard
                measure={measure}
                showHeader={false}
                showStats={false}
                className="bg-muted/60 px-6"
              />
            )}
          />
        </TabsContent>

        <TabsContent value="text" className="m-0">
          {isSearching ? (
            <SearchExcerptList
              query={corpusSearch.normalizedQuery}
              results={corpusSearch.results}
              total={corpusSearch.response?.total}
              ready={corpusSearch.ready}
              loading={corpusSearch.loading}
              loadingMore={corpusSearch.loadingMore}
              error={corpusSearch.error}
              hasMore={corpusSearch.hasMore}
              onLoadMore={corpusSearch.loadMore}
              showPlanMetadata={false}
              className="mx-auto max-w-3xl px-6 py-6 sm:px-10"
              onSelect={(result: SearchResult) => {
                const anchor = result.profile_href?.split("#")[1];
                if (!anchor) return;
                const nextSelection = selectionFromHash(
                  goals,
                  documentElements,
                  orgIndex,
                  `#${anchor}`
                );
                if (!nextSelection) return;
                onSelect(nextSelection, { clearSearch: true });
              }}
            />
          ) : (
            <article className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8 sm:px-10 sm:py-12">
              {selection.type === "plan" ? (
                <PlanArticle
                  document={document}
                  goals={goals}
                  rootGoals={rootGoals}
                  hierarchy={hierarchy}
                  documentElements={documentElements}
                  orgIndex={orgIndex}
                  onSelect={onSelect}
                />
              ) : selection.type === "goal" ? (
                <GoalArticle
                  goal={selection.goal}
                  hierarchy={hierarchy}
                  onSelect={onSelect}
                  onOpenOrg={onOpenOrg}
                />
              ) : selection.type === "objective" ? (
                <ObjectiveArticle
                  goal={selection.goal}
                  objective={selection.objective}
                  hierarchy={hierarchy}
                  onSelect={onSelect}
                  onOpenOrg={onOpenOrg}
                />
              ) : selection.type === "strategy" ? (
                <StrategyArticle
                  goal={selection.goal}
                  objective={selection.objective}
                  element={selection.element}
                  onSelect={onSelect}
                  onOpenOrg={onOpenOrg}
                />
              ) : selection.type === "element" ? (
                <ElementArticle
                  goal={selection.goal}
                  objective={selection.objective}
                  element={selection.element}
                  hierarchy={hierarchy}
                  onSelect={onSelect}
                  onOpenOrg={onOpenOrg}
                />
              ) : selection.type === "org" ? (
                <OrgArticle
                  entry={selection.org}
                  orgIndex={orgIndex}
                  goals={goals}
                  hierarchy={hierarchy}
                  onSelect={onSelect}
                />
              ) : (
                <MeasureArticle selection={selection} />
              )}
            </article>
          )}
        </TabsContent>

        <TabsContent value="connections" className="m-0">
          {connections ? (
            <ConnectionsDashboard
              goals={goals}
              response={connections}
              query={searchQuery}
              priorityScope={connectionPriorityScope}
              sourceType={connectionSourceType}
              groupByGoal={connectionsByGoal}
              onGroupByGoalChange={(byGoal) =>
                updateSearchParams({ group: byGoal ? null : "flat" })
              }
              selectedConnectionKey={selectedConnectionKey}
              onSelectedConnectionKeyChange={(key) =>
                setDetailParam(
                  key
                    ? planProfileDetailParam({ type: "connection", key })
                    : null
                )
              }
            />
          ) : null}
        </TabsContent>

        <TabsContent value="wins" className="m-0">
          <WinsDashboard
            agencyName={document.agency_name}
            agencyAbbreviation={document.agency_abbreviation}
            goals={goals}
            objectiveTotal={goals.reduce(
              (total, goal) => total + (goal.objectives?.length ?? 0),
              0
            )}
            filters={winsFilters}
            query={searchQuery}
            onFilterOptions={setWinsFilterOptions}
            onFiltersChange={setWinsFilters}
            mentionsView={mentionsView}
            onMentionsViewChange={(view) =>
              updateSearchParams({
                mentions: view === "geographies" ? null : view,
              })
            }
            selectedWinId={selectedWinId}
            onSelectedWinIdChange={(winId) =>
              setDetailParam(
                winId != null
                  ? planProfileDetailParam({ type: "win", id: winId })
                  : null
              )
            }
          />
        </TabsContent>

      </div>

      <CitationDialog
        open={sourceOpen}
        onOpenChange={setSourceOpen}
        documentId={document.id}
        page={sourceReference.page || undefined}
        documentTitle={`${sourceReference.label} source`}
      />
    </Tabs>
  );
}

/** Force Chromium to repaint a pane's scrollbar by toggling overflow for a
 * frame (scroll position preserved). Needed because hover-dependent
 * ::-webkit-scrollbar styles don't repaint on their own when :hover flips. */
function repaintScrollbar(event: MouseEvent<HTMLDivElement>) {
  const pane = event.currentTarget;
  const { scrollTop } = pane;
  pane.style.overflowY = "hidden";
  requestAnimationFrame(() => {
    pane.style.overflowY = "";
    pane.scrollTop = scrollTop;
  });
}

function TreasuryFilterDropdown({
  role,
  value,
  options,
  narrowed,
  onChange,
}: {
  role: FilterRole;
  value: string;
  options: FilterOption[];
  narrowed: boolean;
  onChange: (role: FilterRole, key: string) => void;
}) {
  const config = FILTER_CONFIG[role];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          // Transparent so the trigger takes on the sidebar card's muted
          // fill instead of sitting on it as a lighter box; border one step
          // darker than the default since it sits on the darker fill.
          className="h-9 w-full justify-between gap-2 border-taupe-400/60 bg-transparent px-3 text-xs font-normal"
        >
          <span className="truncate">{config.triggerLabel}</span>
          {narrowed ? (
            <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
              {options.length}
            </span>
          ) : null}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
        <DropdownMenuLabel className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
          {config.label}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {options.length > 0 ? (
            options.map((option) => {
              const selected = option.key === value;
              return (
                <DropdownMenuItem
                  key={option.key}
                  className={cn("gap-3", selected && "bg-accent text-accent-foreground")}
                  onSelect={() => onChange(role, selected ? "" : option.key)}
                >
                  <span className="min-w-0 flex-1 truncate">{option.shortLabel}</span>
                  <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1.5 text-[11px]">
                    {option.count}
                  </Badge>
                </DropdownMenuItem>
              );
            })
          ) : (
            <DropdownMenuItem disabled>{config.emptyLabel}</DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TreasuryFilterControls({
  filters,
  filterOptions,
  fallbackOptions,
  onFilterChange,
}: {
  filters: TreasuryFilters;
  filterOptions: Record<FilterRole, FilterOption[]>;
  fallbackOptions: Record<FilterRole, FilterOption[]>;
  onFilterChange: (role: FilterRole, key: string) => void;
}) {
  const activeOptions = FILTER_ROLES.flatMap((role) => {
    const key = filters[role];
    if (!key) return [];
    const option =
      filterOptions[role].find((candidate) => candidate.key === key) ||
      fallbackOptions[role].find((candidate) => candidate.key === key);
    return option ? [{ role, option }] : [{ role, option: { key, label: key, shortLabel: key, count: 0 } }];
  });

  // Modular profile: only offer the filters this plan actually has content
  // for (judged against the unfiltered option set, so an applied filter
  // doesn't hide its own dropdown).
  const visibleRoles = FILTER_ROLES.filter(
    (role) => fallbackOptions[role].length > 0 || Boolean(filters[role])
  );
  if (visibleRoles.length === 0) return null;
  const gridCols =
    visibleRoles.length === 1
      ? "sm:grid-cols-1"
      : visibleRoles.length === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-3";

  return (
    <div className="flex flex-col gap-2">
      <div className={cn("grid grid-cols-1 gap-2", gridCols)}>
        {visibleRoles.map((role) => (
          <TreasuryFilterDropdown
            key={role}
            role={role}
            value={filters[role]}
            options={filterOptions[role]}
            narrowed={FILTER_ROLES.some((otherRole) => otherRole !== role && Boolean(filters[otherRole]))}
            onChange={onFilterChange}
          />
        ))}
      </div>
      {activeOptions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {activeOptions.map(({ role, option }) => (
            <button
              key={`${role}:${option.key}`}
              type="button"
              className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground px-2 text-[11px] font-medium leading-none text-background transition-colors hover:bg-foreground/90"
              onClick={() => onFilterChange(role, "")}
              aria-label={`Remove ${FILTER_CONFIG[role].label} filter ${option.shortLabel}`}
            >
              <X className="h-3 w-3" />
              <span>{option.shortLabel}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThreadTogglePill({
  count,
  label,
  expanded,
  onClick,
  className,
}: {
  count: number;
  label: string;
  expanded: boolean;
  onClick: () => void;
  className?: string;
}) {
  if (count === 0) return null;
  return (
    <button
      type="button"
      aria-expanded={expanded}
      className={cn(
        "inline-flex shrink-0 border-b px-0 pb-0.5 text-[11px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        expanded
          ? "border-foreground text-foreground"
          : "border-transparent text-muted-foreground hover:border-muted-foreground hover:text-foreground",
        className
      )}
      onClick={onClick}
    >
      <span>{count} {count === 1 ? label.replace(/s$/, "") : label}</span>
    </button>
  );
}

function ThreadConnector({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute -left-[18px] top-0 h-4 w-[17px] rounded-bl-xl border-b border-l border-border",
        className
      )}
    />
  );
}

function OutlineMeasureList({
  rows,
  goal,
  objective,
  onSelect,
  className,
}: {
  rows: MeasureRow[];
  goal: Goal;
  objective?: Objective;
  onSelect: (selection: ArticleSelection) => void;
  className?: string;
}) {
  if (rows.length === 0) return null;

  return (
    <div className={cn("mt-1.5 space-y-0.5 border-l pl-1", className || "ml-10")}>
      {rows.map((row) => (
        <button
          key={`${row.measure.id}-${row.element?.id || objective?.id || "goal"}`}
          type="button"
          className="block w-full rounded-sm py-1 pl-2 pr-1 text-left text-xs leading-5 transition-colors hover:bg-muted/60"
          onClick={() => onSelect(selectionForMeasureRow(row, goal, objective))}
        >
          <span className="block min-w-0">
            <span className="line-clamp-2 text-foreground">{row.measure.name}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function AttachedGoalOutlineRows({
  goals,
  hierarchy,
  showRail = false,
  onSelect,
}: {
  goals: Goal[];
  hierarchy: GoalHierarchy;
  showRail?: boolean;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const [expandedMeasureGoals, setExpandedMeasureGoals] = useState<Set<number>>(
    () => new Set()
  );
  const [expandedChildGoals, setExpandedChildGoals] = useState<Set<number>>(
    () => new Set()
  );
  if (goals.length === 0) return null;

  const toggleMeasures = (goalId: number) => {
    setExpandedMeasureGoals((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  };

  const toggleChildGoals = (goalId: number) => {
    setExpandedChildGoals((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  };

  return (
    <div
      className={cn("relative mt-2 space-y-1", showRail && "border-l pl-1")}
      data-attached-goals
    >
      {goals.map((goal) => {
        const rows = measureRowsForGoal(goal);
        const childGoals = attachedGoalsForGoal(hierarchy, goal.id);
        const measuresExpanded = expandedMeasureGoals.has(goal.id);
        const childGoalsExpanded = expandedChildGoals.has(goal.id);
        const eyebrow = isAgencyPriorityGoal(goal)
          ? undefined
          : goal.alias ||
            (goal.number ? `Goal ${cleanGoalNumber(goal.number)}` : "Goal");
        return (
          <div key={goal.id} className="rounded-sm px-2 py-1 hover:bg-muted/60">
            <button
              type="button"
              className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => onSelect({ type: "goal", goal })}
            >
              {eyebrow ? (
                <span className="block text-[10px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                  {eyebrow}
                </span>
              ) : null}
              <span
                className={cn(
                  "line-clamp-3 block text-xs leading-5 text-foreground",
                  eyebrow && "mt-0.5"
                )}
              >
                {goal.title}
              </span>
            </button>
            {childGoals.length > 0 || rows.length > 0 ? (
              <div className="mt-0.5 flex flex-wrap gap-3">
                {childGoals.length > 0 ? (
                  <ThreadTogglePill
                    count={childGoals.length}
                    label={countNoun(childGoals.length, "goal")}
                    expanded={childGoalsExpanded}
                    onClick={() => toggleChildGoals(goal.id)}
                  />
                ) : null}
                {rows.length > 0 ? (
                  <ThreadTogglePill
                    count={rows.length}
                    label={countNoun(
                      rows.length,
                      indicatorNoun(rows.map((row) => row.measure))
                    )}
                    expanded={measuresExpanded}
                    onClick={() => toggleMeasures(goal.id)}
                  />
                ) : null}
              </div>
            ) : null}
            {measuresExpanded ? (
              <OutlineMeasureList
                rows={rows}
                goal={goal}
                onSelect={onSelect}
                className="ml-2"
              />
            ) : null}
            {childGoalsExpanded ? (
              <AttachedGoalOutlineRows
                goals={childGoals}
                hierarchy={hierarchy}
                onSelect={onSelect}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function GoalStrategyOutlineRows({
  goal,
  strategies,
  onSelect,
}: {
  goal: Goal;
  strategies: StrategicPlanElement[];
  onSelect: (selection: ArticleSelection) => void;
}) {
  return (
    <div className="relative ml-2 mt-2 space-y-0.5 border-l pl-1">
      {groupByCategory(strategies).map((group, groupIndex) => (
        <div key={group.category ?? `group-${groupIndex}`} className="space-y-0.5">
          {group.category ? (
            <div className="px-2 pt-1 text-[11px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              {group.category}
            </div>
          ) : null}
          {group.elements.map((strategy) => (
            <div key={strategy.id} className="rounded-sm px-2 py-1 transition-colors hover:bg-muted/60 focus-within:bg-muted/60">
              <button
                type="button"
                className="block w-full rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                onClick={() => onSelect({ type: "element", goal, element: strategy })}
              >
                <span className="line-clamp-3 min-w-0 text-xs leading-5 text-foreground">
                  {elementTitle(strategy)}
                </span>
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function StrategyOutlineRows({
  goal,
  objective,
  hierarchy,
  expandedKeys,
  toggleKey,
  onSelect,
}: {
  goal: Goal;
  objective: Objective;
  hierarchy: GoalHierarchy;
  expandedKeys: Set<string>;
  toggleKey: (key: string) => void;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const strategies = strategyElements(objective);
  if (strategies.length === 0) return null;
  // Without indicator pills the rows are plain titles — use the same tight
  // rhythm as the indicators list instead of pill-sized gaps.
  const tight = !strategies.some(
    (strategy) => measureRowsForStrategy(objective, strategy, hierarchy).length > 0
  );
  const gap = tight ? "space-y-0.5" : "space-y-1";

  return (
    <div className={cn("relative mt-2 border-l pl-1", gap)}>
      {groupByCategory(strategies).map((group, groupIndex) => (
        <div key={group.category ?? `group-${groupIndex}`} className={gap}>
          {group.category ? (
            <div className="px-2 pt-1 text-[11px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              {group.category}
            </div>
          ) : null}
          <div className={cn(gap, group.category && "ml-2 border-l pl-1.5")}>
          {group.elements.map((strategy) => {
            const rows = measureRowsForStrategy(objective, strategy, hierarchy);
            const measureKey = `strategy-measures-${strategy.id}`;
            const expanded = expandedKeys.has(measureKey);
            return (
              <div key={strategy.id}>
                <div className="space-y-1">
                  <div className="group/strategy rounded-sm px-2 py-1 transition-colors hover:bg-muted/60 focus-within:bg-muted/60">
                    <div className="min-w-0">
                      <button
                        type="button"
                        className="block w-full rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        onClick={() => onSelect({ type: "strategy", goal, objective, element: strategy })}
                      >
                        <span className="line-clamp-3 min-w-0 text-xs leading-5 text-foreground">
                          {elementTitle(strategy)}
                        </span>
                      </button>
                      {rows.length > 0 ? (
                        <div className="mt-0.5 flex flex-wrap gap-3">
                          <ThreadTogglePill
                            count={rows.length}
                            label={countNoun(rows.length, indicatorNoun(rows.map((row) => row.measure)))}
                            expanded={expanded}
                            onClick={() => toggleKey(measureKey)}
                            className={expanded ? undefined : "group-hover/strategy:border-muted-foreground"}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {expanded ? (
                    <OutlineMeasureList
                      rows={rows}
                      goal={goal}
                      objective={objective}
                      onSelect={onSelect}
                      className="ml-3"
                    />
                  ) : null}
                  <AttachedGoalOutlineRows
                    goals={attachedGoalsForElement(hierarchy, strategy.id)}
                    hierarchy={hierarchy}
                    onSelect={onSelect}
                  />
                </div>
              </div>
            );
          })}
          </div>
        </div>
      ))}
    </div>
  );
}

function SubGoalOutlineRows({
  goal,
  objective,
  hierarchy,
  elements,
  expandedKeys,
  toggleKey,
  onSelect,
}: {
  goal: Goal;
  objective: Objective;
  hierarchy: GoalHierarchy;
  elements?: StrategicPlanElement[];
  expandedKeys: Set<string>;
  toggleKey: (key: string) => void;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const subGoals = elements ?? subGoalElements(objective);
  if (subGoals.length === 0) return null;
  const tight = !subGoals.some(
    (subGoal) => measureRowsForSubGoal(objective, subGoal, hierarchy).length > 0
  );

  return (
    <div className={cn("relative mt-2 border-l pl-1", tight ? "space-y-0.5" : "space-y-1")}>
      {subGoals.map((subGoal) => {
        const rows = measureRowsForSubGoal(objective, subGoal, hierarchy);
        const measureKey = `subgoal-measures-${subGoal.id}`;
        const goalKey = `subgoal-goals-${subGoal.id}`;
        const measuresExpanded = expandedKeys.has(measureKey);
        const goalsExpanded = expandedKeys.has(goalKey);
        const directGoalLikeChildren = directGoalLikeChildrenForElement(
          hierarchy,
          subGoal
        );
        const nestedSubGoals = directGoalLikeChildren.flatMap((node) =>
          node.kind === "element" ? [node.element] : []
        );
        const attachedGoals = directGoalLikeChildren.flatMap((node) =>
          node.kind === "goal" ? [node.goal] : []
        );
        return (
          <div key={subGoal.id}>
            <div className="space-y-1">
              <div className="group/subgoal rounded-sm px-2 py-1 transition-colors hover:bg-muted/60 focus-within:bg-muted/60">
                <div className="min-w-0">
                  <button
                    type="button"
                    className="block w-full rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => onSelect({ type: "element", goal, objective, element: subGoal })}
                  >
                    <span className="line-clamp-3 min-w-0 text-xs leading-5 text-foreground">
                      {elementTitle(subGoal)}
                    </span>
                  </button>
                  {directGoalLikeChildren.length > 0 || rows.length > 0 ? (
                    <div className="mt-0.5 flex flex-wrap gap-3">
                      {directGoalLikeChildren.length > 0 ? (
                        <ThreadTogglePill
                          count={directGoalLikeChildren.length}
                          label={countNoun(directGoalLikeChildren.length, "goal")}
                          expanded={goalsExpanded}
                          onClick={() => toggleKey(goalKey)}
                          className={
                            goalsExpanded
                              ? undefined
                              : "group-hover/subgoal:border-muted-foreground"
                          }
                        />
                      ) : null}
                      {rows.length > 0 ? (
                        <ThreadTogglePill
                          count={rows.length}
                          label={countNoun(
                            rows.length,
                            indicatorNoun(rows.map((row) => row.measure))
                          )}
                          expanded={measuresExpanded}
                          onClick={() => toggleKey(measureKey)}
                          className={
                            measuresExpanded
                              ? undefined
                              : "group-hover/subgoal:border-muted-foreground"
                          }
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
              {measuresExpanded ? (
                <OutlineMeasureList
                  rows={rows}
                  goal={goal}
                  objective={objective}
                  onSelect={onSelect}
                  className="ml-3"
                />
              ) : null}
              {goalsExpanded ? (
                <>
                  <SubGoalOutlineRows
                    goal={goal}
                    objective={objective}
                    hierarchy={hierarchy}
                    elements={nestedSubGoals}
                    expandedKeys={expandedKeys}
                    toggleKey={toggleKey}
                    onSelect={onSelect}
                  />
                  <AttachedGoalOutlineRows
                    goals={attachedGoals}
                    hierarchy={hierarchy}
                    onSelect={onSelect}
                  />
                </>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ObjectiveOutlineList({
  goal,
  objectives,
  hierarchy,
  onSelect,
}: {
  goal: Goal;
  objectives: Objective[];
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  if (objectives.length === 0) return null;

  const toggleKey = (key: string, closeKeys: string[] = []) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      const shouldOpen = !next.has(key);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      if (shouldOpen) {
        closeKeys.forEach((closeKey) => next.delete(closeKey));
      }
      return next;
    });
  };

  return (
    <div className="relative space-y-0 pl-8 pt-3">
      {/* bridge the gap between the goal rail above and the first row */}
      <span aria-hidden="true" className="absolute left-[14px] top-0 h-3 w-px bg-border" />
      {objectives.map((objective, index) => {
        const rows = measureRowsForObjective(objective, hierarchy);
        const strategies = strategyElements(objective);
        const directGoalLikeChildren = directGoalLikeChildrenForObjective(
          hierarchy,
          objective
        );
        const attachedGoals = attachedGoalsForObjective(hierarchy, objective.id);
        const subGoalCount = directGoalLikeChildren.length;
        const metadataKinds = objectiveOutlineMetadataKinds({
          subgoalCount: subGoalCount,
          strategyCount: strategies.length,
          indicatorCount: rows.length,
        });
        const showSubGoals = metadataKinds.includes("subgoals");
        const showStrategies = metadataKinds.includes("strategies");
        const showIndicators = metadataKinds.includes("indicators");
        const hasMetadata = metadataKinds.length > 0;
        const measureKey = `objective-measures-${objective.id}`;
        const strategyKey = `objective-strategies-${objective.id}`;
        const subgoalKey = `objective-subgoals-${objective.id}`;
        const measuresExpanded = showIndicators && expandedKeys.has(measureKey);
        const strategiesExpanded = showStrategies && expandedKeys.has(strategyKey);
        const subGoalsExpanded = showSubGoals && expandedKeys.has(subgoalKey);
        return (
          <div key={objective.id} className="relative pb-0">
            {index < objectives.length - 1 ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-[18px] top-0 bottom-0 w-px bg-border"
              />
            ) : null}
            {/* Rows with metadata pills carry 3px more top padding — the
                curve's elbow drops the same 3px so it keeps meeting the
                bottom of the title text. */}
            <ThreadConnector className={hasMetadata ? "h-[19px]" : undefined} />
            <div className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-0.5">
              <div className="self-start pb-1 pl-2 pr-0 text-left" aria-hidden="true">
                <span
                  className={cn(
                    "block text-[11px] font-medium leading-5 text-muted-foreground",
                    hasMetadata ? "mt-[5px]" : "mt-[2px]"
                  )}
                >
                  {formatObjectiveNumber(goal, objective, index)}
                </span>
              </div>
              <div className="min-w-0">
                <div
                  className={cn(
                    "group/objective rounded-sm px-1.5 transition-colors hover:bg-muted/60 focus-within:bg-muted/60",
                    hasMetadata ? "py-[5px]" : "py-[2px]"
                  )}
                >
                  <button
                    type="button"
                    className="block w-full rounded-sm text-left leading-[1.25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => onSelect({ type: "objective", goal, objective })}
                  >
                    <span className="min-w-0 text-[13px] font-medium leading-[1.25] text-foreground">
                      {objective.title}
                    </span>
                  </button>

                  {hasMetadata ? (
                  // Indicators pill renders LAST — DOM keeps it first, the
                  // row-reverse flips display order.
                  <div className="mt-[5px] flex flex-row-reverse flex-wrap justify-end gap-3">
                    {showIndicators ? (
                      <ThreadTogglePill
                        count={rows.length}
                        label={countNoun(rows.length, indicatorNoun(rows.map((row) => row.measure)))}
                        expanded={measuresExpanded}
                        onClick={() => toggleKey(measureKey, [strategyKey, subgoalKey])}
                        className={measuresExpanded ? undefined : "group-hover/objective:border-muted-foreground"}
                      />
                    ) : null}
                    {showStrategies ? (
                      <ThreadTogglePill
                        count={strategies.length}
                        label={countNoun(strategies.length, subObjectiveNoun(strategies))}
                        expanded={strategiesExpanded}
                        onClick={() => toggleKey(strategyKey, [measureKey, subgoalKey])}
                        className={strategiesExpanded ? undefined : "group-hover/objective:border-muted-foreground"}
                      />
                    ) : null}
                    {showSubGoals ? (
                      <ThreadTogglePill
                        count={subGoalCount}
                        label={countNoun(subGoalCount, "goal")}
                        expanded={subGoalsExpanded}
                        onClick={() => toggleKey(subgoalKey, [measureKey, strategyKey])}
                        className={subGoalsExpanded ? undefined : "group-hover/objective:border-muted-foreground"}
                      />
                    ) : null}
                  </div>
                  ) : null}
                </div>

                {measuresExpanded ? (
                  <OutlineMeasureList
                    rows={rows}
                    goal={goal}
                    objective={objective}
                    onSelect={onSelect}
                    className="ml-0"
                  />
                ) : null}

                {strategiesExpanded ? (
                  <StrategyOutlineRows
                    goal={goal}
                    objective={objective}
                    hierarchy={hierarchy}
                    expandedKeys={expandedKeys}
                    toggleKey={toggleKey}
                    onSelect={onSelect}
                  />
                ) : null}

                {subGoalsExpanded ? (
                  <>
                    <SubGoalOutlineRows
                      goal={goal}
                      objective={objective}
                      hierarchy={hierarchy}
                      expandedKeys={expandedKeys}
                      toggleKey={toggleKey}
                      onSelect={onSelect}
                    />
                    <AttachedGoalOutlineRows
                      goals={attachedGoals}
                      hierarchy={hierarchy}
                      showRail
                      onSelect={onSelect}
                    />
                  </>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TreasuryHierarchy({
  visibleGoalData,
  filtersActive,
  hierarchy,
  onSelect,
}: {
  visibleGoalData: GoalData[];
  filtersActive: boolean;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ArticleSelection) => void;
}) {
  const [expandedGoalMeasures, setExpandedGoalMeasures] = useState<Set<number>>(
    () => new Set()
  );
  const [expandedGoalStrategies, setExpandedGoalStrategies] = useState<Set<number>>(
    () => new Set()
  );
  const [expandedGoalSubgoals, setExpandedGoalSubgoals] = useState<Set<number>>(
    () => new Set()
  );
  if (visibleGoalData.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
        No goals or objectives match the current filters.
      </div>
    );
  }
  const toggleGoalStrategies = (goalId: number) => {
    setExpandedGoalStrategies((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  };
  const toggleGoalMeasures = (goalId: number) => {
    setExpandedGoalMeasures((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  };
  const toggleGoalSubgoals = (goalId: number) => {
    setExpandedGoalSubgoals((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {visibleGoalData.map((item) => {
        const goal = item.goal;
        const objectives = filtersActive ? item.filteredObjectives : goal.objectives;
        const goalNumber = cleanGoalNumber(goal.number);
        // Show goal-level indicators only when the goal level is where the
        // plan puts them exclusively (OPM) — if any objective beneath carries
        // indicators, they group there instead.
        const goalElementRows = measureRowsForGoalElements(goal);
        const goalMeasureRows =
          goalElementRows.length > 0 &&
          measureRowsForObjectives(goal.objectives).length === 0
            ? goalElementRows
            : [];
        const goalMeasuresExpanded = expandedGoalMeasures.has(goal.id);
        const goalStrategies = goalPlanElements(goal, "sub_objective");
        const goalStrategiesExpanded = expandedGoalStrategies.has(goal.id);
        const goalSubgoals = attachedGoalsForGoal(hierarchy, goal.id);
        const goalSubgoalsExpanded = expandedGoalSubgoals.has(goal.id);
        const hasGoalMetadata =
          goalSubgoals.length > 0 ||
          goalMeasureRows.length > 0 ||
          goalStrategies.length > 0;
        return (
          <section
            key={goal.id}
            className="relative border-b pb-5 last:border-b-0"
            data-goal-outline-id={goal.id}
          >
            <div className="flex gap-1">
              <div className="flex w-7 shrink-0 flex-col">
                <button
                  type="button"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted font-serif text-xs font-bold text-foreground transition-colors hover:bg-muted/80"
                  onClick={() => onSelect({ type: "goal", goal })}
                  aria-label={goal.number ? `Open ${goal.number}` : "Open goal"}
                >
                  {goalNumber || "G"}
                </button>
                {objectives.length > 0 ? (
                  <span aria-hidden="true" className="ml-[14px] w-px flex-1 self-start bg-border" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="group/goal mt-[3px] rounded-md px-2 py-0.5 transition-colors hover:bg-muted/60 focus-within:bg-muted/60">
                  <button
                    type="button"
                    className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => onSelect({ type: "goal", goal })}
                  >
                    <div className="text-sm font-semibold leading-5 text-foreground">{goal.title}</div>
                  </button>
                  {hasGoalMetadata ? (
                    <div className="mt-[5px] flex flex-wrap gap-3">
                      {goalSubgoals.length > 0 ? (
                        <ThreadTogglePill
                          count={goalSubgoals.length}
                          label={countNoun(goalSubgoals.length, "subgoal")}
                          expanded={goalSubgoalsExpanded}
                          onClick={() => toggleGoalSubgoals(goal.id)}
                          className={
                            goalSubgoalsExpanded
                              ? undefined
                              : "group-hover/goal:border-muted-foreground"
                          }
                        />
                      ) : null}
                      {goalStrategies.length > 0 ? (
                        <ThreadTogglePill
                          count={goalStrategies.length}
                          label={countNoun(goalStrategies.length, subObjectiveNoun(goalStrategies))}
                          expanded={goalStrategiesExpanded}
                          onClick={() => toggleGoalStrategies(goal.id)}
                          className={goalStrategiesExpanded ? undefined : "group-hover/goal:border-muted-foreground"}
                        />
                      ) : null}
                      {goalMeasureRows.length > 0 ? (
                        <ThreadTogglePill
                          count={goalMeasureRows.length}
                          label={countNoun(goalMeasureRows.length, indicatorNoun(goalMeasureRows.map((row) => row.measure)))}
                          expanded={goalMeasuresExpanded}
                          onClick={() => toggleGoalMeasures(goal.id)}
                          className={goalMeasuresExpanded ? undefined : "group-hover/goal:border-muted-foreground"}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {goalStrategiesExpanded && goalStrategies.length > 0 ? (
                  <GoalStrategyOutlineRows goal={goal} strategies={goalStrategies} onSelect={onSelect} />
                ) : null}

                {goalMeasuresExpanded && goalMeasureRows.length > 0 ? (
                  <OutlineMeasureList
                    rows={goalMeasureRows}
                    goal={goal}
                    onSelect={onSelect}
                    className="ml-2"
                  />
                ) : null}

                {goalSubgoalsExpanded && goalSubgoals.length > 0 ? (
                  <AttachedGoalOutlineRows
                    goals={goalSubgoals}
                    hierarchy={hierarchy}
                    showRail
                    onSelect={onSelect}
                  />
                ) : null}
              </div>
            </div>

            {objectives.length > 0 ? (
              <ObjectiveOutlineList
                goal={goal}
                objectives={objectives}
                hierarchy={hierarchy}
                onSelect={onSelect}
              />
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

function defaultSelection(review: EvaluationReview): ArticleSelection {
  void review;
  return { type: "plan" };
}

function initialSelection(review: EvaluationReview, hash: string): ArticleSelection {
  return (
    selectionFromHash(
      review.llm_goals,
      review.document_elements ?? [],
      buildOrgIndexFromReview(review),
      hash
    ) || defaultSelection(review)
  );
}

const DESKTOP_PLAN_PROFILE_QUERY = "(min-width: 1280px)";

/** Mount exactly one article pane so URL-driven portaled sheets cannot duplicate. */
function useDesktopPlanProfileLayout(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(DESKTOP_PLAN_PROFILE_QUERY).matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(DESKTOP_PLAN_PROFILE_QUERY);
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

export default function PlanProfile({
  document,
  review,
  onBack,
}: {
  document: Document;
  review: EvaluationReview;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const treeOrganization = searchParams.get("tree_org") ?? "";
  const filters = useMemo<TreasuryFilters>(
    () => ({ support: treeOrganization }),
    [treeOrganization]
  );
  const [selection, setSelection] = useState<ArticleSelection>(() =>
    initialSelection(review, location.hash)
  );
  const activeTab = tabFromSearchParams(searchParams);
  const articleQuery = searchParams.get("q") ?? "";
  const isDesktopLayout = useDesktopPlanProfileLayout();

  const goals = review.llm_goals;
  const goalHierarchy = useMemo(
    () => buildGoalHierarchy(goals, review.document_elements ?? []),
    [goals, review.document_elements]
  );
  const rootGoals = goalHierarchy.rootGoals;
  const orgIndex = useMemo(() => buildOrgIndexFromReview(review), [review]);
  // Computed once here so the responsive article pane and its children share
  // one stable analytics object across layout changes.
  const measureAnalytics = useMemo(
    () =>
      buildPlanMeasureAnalytics(
        profileGoalsForMeasureAnalytics(goals),
        profileElementTree(review.document_elements)
      ),
    [goals, review.document_elements]
  );
  // The Dashboard tab exists only when the plan defines measures/KPIs.
  const hasDashboard = measureAnalytics.hasMeasures;
  // The list is loaded once here and shared by both responsive panes. A
  // connection tab is public only when the backend exposes a published run.
  const [connections, setConnections] = useState<PlanConnectionsResponse | null>(null);
  const [connectionsResolved, setConnectionsResolved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setConnections(null);
    setConnectionsResolved(false);
    getDocumentConnections(document.id, undefined, controller.signal)
      .then(setConnections)
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        void requestError;
        setConnections(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setConnectionsResolved(true);
      });
    return () => controller.abort();
  }, [document.id]);
  // Wins tabs exist only for agencies with press-release wins coverage —
  // resolved against the same source registry the Wins panel queries.
  const [hasWins, setHasWins] = useState(false);
  const [winsAvailabilityResolved, setWinsAvailabilityResolved] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setHasWins(false);
    setWinsAvailabilityResolved(false);
    (async () => {
      try {
        const sources = await getPressReleaseSources();
        if (cancelled) return;
        setHasWins(
          Boolean(
            resolveSourceKey(document.agency_name || "", sources) ||
              resolveSourceKey(document.agency_abbreviation || "", sources)
          )
        );
      } catch {
        if (!cancelled) setHasWins(false);
      } finally {
        if (!cancelled) setWinsAvailabilityResolved(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [document.agency_name, document.agency_abbreviation]);
  const publishedConnectionRunId =
    connections &&
    (connections.available ||
      connections.total > 0 ||
      connections.run_id != null ||
      (connections.runs?.length ?? 0) > 0)
      ? connections.run_id ??
        connections.runs?.[0]?.run_id ??
        connections.runs?.[0]?.id ??
        0
      : null;
  const visibleTabs = planProfileTabsFor({
    hasDashboard,
    connectionRunId: publishedConnectionRunId,
    hasWins,
  });
  // A stale URL pointing at a hidden tab clamps to Narrative.
  const effectiveTab = effectivePlanProfileTab({
    activeTab,
    hasDashboard,
    connectionRunId: publishedConnectionRunId,
    hasWins,
  });
  const requestedView = searchParams.get("view");
  const legacyTab = searchParams.get("tab");
  const parsedRequestedTab = parseTreasuryContentTab(requestedView || legacyTab);
  useEffect(() => {
    const rawTab = requestedView || legacyTab;
    if (!rawTab) return;
    const legacyCbjPatch = legacyCbjPlanProfilePatch(rawTab);
    if (legacyCbjPatch) {
      updateSearchParams(legacyCbjPatch, { replace: true });
      return;
    }
    if (!parsedRequestedTab) {
      updateSearchParams(
        { view: null, tab: null, detail: null },
        { replace: true }
      );
      return;
    }
    if (
      !requestedView ||
      parsedRequestedTab === "text" ||
      requestedView !== parsedRequestedTab
    ) {
      updateSearchParams(
        {
          view: parsedRequestedTab === "text" ? null : parsedRequestedTab,
          tab: null,
          ...(parsedRequestedTab === "text" ? { detail: null } : {}),
        },
        { replace: true }
      );
      return;
    }
    const availabilityResolved =
      parsedRequestedTab === "dashboard"
        ? true
        : parsedRequestedTab === "connections"
          ? connectionsResolved
          : winsAvailabilityResolved;
    if (availabilityResolved && effectiveTab !== parsedRequestedTab) {
      updateSearchParams(
        { view: null, tab: null, detail: null },
        { replace: true }
      );
    }
  }, [
    connectionsResolved,
    effectiveTab,
    legacyTab,
    parsedRequestedTab,
    requestedView,
    updateSearchParams,
    winsAvailabilityResolved,
  ]);
  const mergedDocument = { ...document, ...review.document };
  const filtersActive = FILTER_ROLES.some((role) => Boolean(filters[role]));
  const filterOptions = useMemo<Record<FilterRole, FilterOption[]>>(
    () => ({
      support: relationFilterOptions(goals, "support", filters),
    }),
    [filters, goals]
  );
  const fallbackOptions = useMemo<Record<FilterRole, FilterOption[]>>(
    () => ({
      support: relationFilterOptions(goals, "support", EMPTY_TREASURY_FILTERS),
    }),
    [goals]
  );

  const goalData = useMemo<GoalData[]>(() => {
    return rootGoals.map((goal) => {
      const filteredObjectives = goal.objectives.filter((objective) => {
        return objectiveMatchesFilters(objective, filters, undefined, goal);
      });
      return {
        goal,
        filteredObjectives,
        includeGoal: filtersActive ? filteredObjectives.length > 0 : true,
      };
    });
  }, [filters, filtersActive, rootGoals]);

  const visibleGoalData = filtersActive ? goalData.filter((item) => item.includeGoal) : goalData;

  useEffect(() => {
    setSelection(
      selectionFromHash(
        goals,
        review.document_elements ?? [],
        orgIndex,
        location.hash
      ) || defaultSelection(review)
    );
  }, [goals, location.hash, orgIndex, review]);

  const handleArticleSelect = (
    nextSelection: ArticleSelection,
    options?: ArticleNavigationOptions
  ) => {
    setSelection(nextSelection);
    const destinationTab = options?.tab ?? effectiveTab;
    const nextHash =
      nextSelection.type === "plan" ? "" : `#${selectionHash(nextSelection)}`;
    const patch = {
      ...filterPatchForSelection(destinationTab, nextSelection),
      ...(options?.tab
        ? {
            view: options.tab === "text" ? null : options.tab,
            tab: null,
            detail: null,
          }
        : {}),
      ...(options?.clearSearch ? { q: null, detail: null } : {}),
      ...(options?.searchPatch ?? {}),
    };
    const baseTarget = buildUrlSearchNavigationTarget(location, patch);
    const target = { ...baseTarget, hash: nextHash };
    if (
      target.pathname === location.pathname &&
      target.search === location.search &&
      target.hash === location.hash
    ) {
      return;
    }
    navigate(target);
  };

  const handleTabChange = (nextTab: TreasuryContentTab) => {
    updateSearchParams({
      view: nextTab === "text" ? null : nextTab,
      tab: null,
      detail: null,
      ...filterPatchForSelection(nextTab, selection),
    });
  };

  const handleFilterChange = (role: FilterRole, key: string) => {
    if (role === "support") updateSearchParams({ tree_org: key || null });
  };

  const setArticleQuery = (query: string) => {
    updateSearchParams({ q: query || null, detail: null }, { replace: true });
  };

  return (
    <div className="h-screen overflow-hidden bg-background">
      <div className="grid h-full grid-cols-1 xl:grid-cols-[minmax(360px,520px)_minmax(0,1fr)]">
        <div
          data-plan-profile-scroll
          className="hover-scrollbar min-h-0 overflow-y-auto px-3 py-4 [scrollbar-gutter:stable] sm:p-6 xl:pr-4"
          // Chromium doesn't reliably repaint hover-dependent scrollbar
          // styles when :hover flips (or after a DOM change like selecting
          // a tree node), leaving the thumb stuck in its previous state —
          // briefly toggling overflow on both enter and leave forces the
          // redraw each way.
          onMouseEnter={repaintScrollbar}
          onMouseLeave={repaintScrollbar}
        >
          <div className="space-y-4 sm:space-y-6">
            <div className="flex items-center gap-2">
              {/* Grid goes to the Explore index; Back retraces the browser
                  history — wherever you actually came from. */}
              <Button
                variant="outline"
                size="icon"
                aria-label="Explore — all plans"
                onClick={onBack}
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button variant="outline" onClick={() => navigate(-1)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
            </div>

            <ReviewDocumentHeader
              document={mergedDocument}
              showDocumentId={false}
              showQa={false}
              showTypeMeta={false}
              className="border-transparent bg-muted/60 shadow-none"
              // Sidebar masthead in the display serif. Tracking splits the
              // difference between CardTitle's default tracking-tight
              // (-0.025em) and normal.
              titleClassName="font-manuka text-4xl font-bold leading-[1.1] tracking-normal"
            >
              {FILTER_ROLES.some(
                (role) => fallbackOptions[role].length > 0 || Boolean(filters[role])
              ) ? (
                <div className="hidden xl:block -mt-2">
                  <TreasuryFilterControls
                    filters={filters}
                    filterOptions={filterOptions}
                    fallbackOptions={fallbackOptions}
                    onFilterChange={handleFilterChange}
                  />
                </div>
              ) : null}
            </ReviewDocumentHeader>

            <div className="hidden xl:block">
              <TreasuryHierarchy
                visibleGoalData={visibleGoalData}
                filtersActive={filtersActive}
                hierarchy={goalHierarchy}
                onSelect={handleArticleSelect}
              />
            </div>

            {!isDesktopLayout ? (
              <ArticlePane
                selection={selection}
                document={mergedDocument}
                goals={goals}
                rootGoals={rootGoals}
                hierarchy={goalHierarchy}
                documentElements={review.document_elements ?? []}
                orgIndex={orgIndex}
                measureAnalytics={measureAnalytics}
                connections={connections}
                visibleTabs={visibleTabs}
                activeTab={effectiveTab}
                onTabChange={handleTabChange}
                onSelect={handleArticleSelect}
                searchQuery={articleQuery}
                setSearchQuery={setArticleQuery}
                className="rounded-xl border"
              />
            ) : null}
          </div>
        </div>

        <div className="hidden h-screen min-h-0 border-l bg-background xl:block">
          {isDesktopLayout ? (
            <ArticlePane
              selection={selection}
              document={mergedDocument}
              goals={goals}
              rootGoals={rootGoals}
              hierarchy={goalHierarchy}
              documentElements={review.document_elements ?? []}
              orgIndex={orgIndex}
              measureAnalytics={measureAnalytics}
              connections={connections}
              visibleTabs={visibleTabs}
              activeTab={effectiveTab}
              onTabChange={handleTabChange}
              onSelect={handleArticleSelect}
              searchQuery={articleQuery}
              setSearchQuery={setArticleQuery}
              className="h-full"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
