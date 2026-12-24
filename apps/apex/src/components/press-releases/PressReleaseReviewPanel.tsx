import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownUp,
  ArrowLeft,
  BarChart3,
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  Loader2,
  MapPin,
  Quote,
  Search,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getPressReleaseDetail,
  getPressReleases,
  getPressReleaseSources,
  type PressReleaseDetail,
  type PressReleaseListItem,
  type PressReleaseMatchAttempt,
  type PressReleaseSourceSummary,
  type WinImpactGeographyItem,
  type WinImpactKeyStatItem,
  type WinImpactOrganizationMention,
  type WinImpactPopulationItem,
} from "@/api/client";
import type { ArticleSelection } from "@/pages/PlanProfile";
import {
  defaultPressReleaseSortDirection,
  pressReleaseDetailParam,
  pressReleaseReviewUrlState,
  type PressReleaseSortKey,
} from "@/lib/press-release-url-state";
import { useUrlSearchState } from "@/lib/url-search-state";
import { cn } from "@/lib/utils";
import { ImpactSection } from "@/components/press-releases/ImpactSection";

type ConfidenceLevel = "high" | "medium" | "low" | string;

const SOURCE_ALIASES: Record<string, string> = {
  usdt: "treas",
};

type PressReleaseReviewPanelProps = {
  source?: string | null;
  agencyName?: string | null;
  agencyAbbreviation?: string | null;
  selection?: ArticleSelection;
  showBackLink?: boolean;
  backHref?: string;
  backLabel?: string;
  className?: string;
};

function normalized(value?: string | null) {
  return (value || "").trim().toLowerCase();
}

function normalizedAgencyKey(value?: string | null) {
  return normalized(value)
    .replace(/[.,]/g, " ")
    .replace(/\b(u\.?s\.?|united states|us)\b/g, " ")
    .replace(/\b(department|dept|agency|administration|office|bureau)\b/g, " ")
    .replace(/\bof\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveSourceKey(requested: string, sources: PressReleaseSourceSummary[]) {
  const requestedKey = normalizedAgencyKey(SOURCE_ALIASES[normalized(requested)] || requested);
  if (!requestedKey) return null;
  const exact = sources.find((source) => normalizedAgencyKey(source.source) === requestedKey);
  return exact?.source ?? null;
}

function formatDate(value?: string | null) {
  if (!value) return "Date unknown";
  return value;
}

const CONFIDENCE_VARIANTS: Record<string, "default" | "secondary" | "outline"> = {
  high: "default",
  medium: "secondary",
  low: "outline",
};

function confidenceVariant(confidence?: ConfidenceLevel | null) {
  if (!confidence) return "outline";
  return CONFIDENCE_VARIANTS[confidence.toLowerCase()] || "outline";
}

const MATCH_CONFIDENCE_CLASSES: Record<string, string> = {
  low: "bg-yellow-200 text-yellow-800 hover:bg-yellow-200",
  medium: "bg-green-200 text-green-800 hover:bg-green-200",
  high: "bg-green-700 text-white hover:bg-green-700",
};

function matchConfidenceBadge(status?: string | null, confidence?: string | null) {
  const isMatch = (status || "").toLowerCase() === "match";
  if (!isMatch) {
    return (
      <Badge className="whitespace-nowrap bg-red-100 text-red-700 hover:bg-red-100">
        Match Confidence Level: N/A
      </Badge>
    );
  }

  const level = (confidence || "").toLowerCase();
  const label = confidence ? confidence.charAt(0).toUpperCase() + confidence.slice(1).toLowerCase() : "Unknown";
  const classes = MATCH_CONFIDENCE_CLASSES[level] || "bg-secondary text-secondary-foreground";

  return <Badge className={cn("whitespace-nowrap", classes)}>Match Confidence Level: {label}</Badge>;
}

// The extraction pipeline occasionally writes the literal string "n/a" instead
// of leaving these fields empty; treat that the same as missing data.
function cleanText(value?: string | null) {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "n/a") return null;
  return trimmed;
}

// ── Grouping helpers ──────────────────────────────────────────────
//
// One press release can carry many independent verdicts: every objective in
// the plan, and every sub-element under it (sub-objectives, strategies,
// etc.), is judged separately. We group those verdicts by goal → objective →
// element so the reviewer sees one coherent card instead of a wall of
// look-alike attempts, and so it's always clear exactly which spine node
// ("Sub-objective 1.2.A", "Objective Statement", ...) each verdict is about.

const ELEMENT_TYPE_LABELS: Record<string, string> = {
  objective_statement: "Objective Statement",
  goal_statement: "Goal Statement",
  sub_objective: "Sub-objective",
  subgoal: "Subgoal",
  critical_initiative: "Critical Initiative",
  how_statement: "How Statement",
  why_statement: "Why Statement",
  desired_outcome: "Desired Outcome",
  learning_agenda_question: "Learning Agenda Question",
  callout: "Callout",
};

function humanizeElementType(type?: string | null) {
  if (!type) return "Objective";
  return (
    ELEMENT_TYPE_LABELS[type] ||
    type
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

function elementLabel(match: PressReleaseMatchAttempt) {
  const kind = humanizeElementType(match.element_type);
  return match.element_number ? `${kind} ${match.element_number}` : kind;
}

function isMatchStatus(match: PressReleaseMatchAttempt) {
  return (match.status || "").toLowerCase() === "match";
}

function compareElementOrder(a: PressReleaseMatchAttempt, b: PressReleaseMatchAttempt) {
  const aIsStatement = (a.element_type || "") === "objective_statement";
  const bIsStatement = (b.element_type || "") === "objective_statement";
  if (aIsStatement !== bIsStatement) return aIsStatement ? -1 : 1;
  const aNum = a.element_number || "";
  const bNum = b.element_number || "";
  if (aNum && bNum) return aNum.localeCompare(bNum, undefined, { numeric: true });
  if (aNum !== bNum) return aNum ? -1 : 1;
  return a.id - b.id;
}

type ObjectiveGroup = {
  objectiveId: number;
  objectiveNumber?: string | null;
  objectiveTitle: string;
  matchVerdicts: PressReleaseMatchAttempt[];
  nonMatchVerdicts: PressReleaseMatchAttempt[];
};

type GoalGroup = {
  goalId: number;
  goalNumber?: string | null;
  goalTitle: string;
  objectives: ObjectiveGroup[];
  matchCount: number;
  nonMatchCount: number;
};

function groupMatchesByGoal(matches: PressReleaseMatchAttempt[]): GoalGroup[] {
  const goalMap = new Map<number, GoalGroup>();

  for (const match of matches) {
    let goal = goalMap.get(match.goal_id);
    if (!goal) {
      goal = {
        goalId: match.goal_id,
        goalNumber: match.goal_number,
        goalTitle: match.goal_title,
        objectives: [],
        matchCount: 0,
        nonMatchCount: 0,
      };
      goalMap.set(match.goal_id, goal);
    }

    let objective = goal.objectives.find((item) => item.objectiveId === match.objective_id);
    if (!objective) {
      objective = {
        objectiveId: match.objective_id,
        objectiveNumber: match.objective_number,
        objectiveTitle: match.objective_title,
        matchVerdicts: [],
        nonMatchVerdicts: [],
      };
      goal.objectives.push(objective);
    }

    if (isMatchStatus(match)) {
      objective.matchVerdicts.push(match);
      goal.matchCount += 1;
    } else {
      objective.nonMatchVerdicts.push(match);
      goal.nonMatchCount += 1;
    }
  }

  const goals = Array.from(goalMap.values());
  for (const goal of goals) {
    goal.objectives.sort((a, b) =>
      (a.objectiveNumber || "").localeCompare(b.objectiveNumber || "", undefined, { numeric: true })
    );
    for (const objective of goal.objectives) {
      objective.matchVerdicts.sort(compareElementOrder);
      objective.nonMatchVerdicts.sort(compareElementOrder);
    }
  }
  goals.sort((a, b) => {
    if (a.matchCount !== b.matchCount) return b.matchCount - a.matchCount;
    return (a.goalNumber || "").localeCompare(b.goalNumber || "", undefined, { numeric: true });
  });
  return goals;
}

type UnifiedImpact = {
  geographies: WinImpactGeographyItem[];
  populations: WinImpactPopulationItem[];
  keyStats: WinImpactKeyStatItem[];
  organizations: WinImpactOrganizationMention[];
  scopeTags: string[];
};

// Merge impact context (geographies/populations/key stats/orgs/scope) across
// every *matched* verdict for this press release into one deduped summary.
// Non-matches are excluded: the model still fills these fields out even when
// it decides an objective doesn't match, so folding those in would attribute
// impact to objectives the release was judged not to advance.
function buildUnifiedImpact(matches: PressReleaseMatchAttempt[]): UnifiedImpact {
  const geographies = new Map<number, WinImpactGeographyItem>();
  const populations = new Map<number, WinImpactPopulationItem>();
  const keyStats = new Map<string, WinImpactKeyStatItem>();
  const organizations = new Map<number, WinImpactOrganizationMention>();
  const scopeTags = new Set<string>();

  for (const match of matches) {
    if (!isMatchStatus(match)) continue;
    (match.geographies ?? []).forEach((geo) => geographies.set(geo.id, geo));
    (match.populations ?? []).forEach((pop) => populations.set(pop.id, pop));
    (match.key_stats ?? []).forEach((stat) => {
      const key = stat.stat.trim().toLowerCase();
      if (key && !keyStats.has(key)) keyStats.set(key, stat);
    });
    (match.organization_mentions ?? []).forEach((org) => organizations.set(org.id, org));
    const tag = cleanText(match.scope_tag);
    if (tag) scopeTags.add(tag);
  }

  return {
    geographies: Array.from(geographies.values()),
    populations: Array.from(populations.values()),
    keyStats: Array.from(keyStats.values()),
    organizations: Array.from(organizations.values()),
    scopeTags: Array.from(scopeTags.values()).sort(),
  };
}

function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return count === 1 ? singular : plural;
}

// ── Presentational pieces ──────────────────────────────────────────

function ElementBadge({ match }: { match: PressReleaseMatchAttempt }) {
  return (
    <Badge variant="outline" className="whitespace-nowrap text-xs font-normal">
      {elementLabel(match)}
    </Badge>
  );
}

function UnifiedImpactSummary({ impact }: { impact: UnifiedImpact }) {
  const hasAny =
    impact.geographies.length > 0 ||
    impact.populations.length > 0 ||
    impact.keyStats.length > 0 ||
    impact.organizations.length > 0 ||
    impact.scopeTags.length > 0;

  if (!hasAny) {
    return (
      <p className="text-xs text-muted-foreground">
        No geography, population, key stat, or organization context identified across matched objectives yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-foreground">Scope:</span>
          {impact.scopeTags.length ? (
            impact.scopeTags.map((tag) => (
              <Badge key={tag} variant="secondary" className="text-xs">
                {tag}
              </Badge>
            ))
          ) : (
            <span className="text-muted-foreground">None identified</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="font-semibold text-foreground">Geographies:</span>
          {impact.geographies.length ? (
            impact.geographies.map((geo) => (
              <Badge key={geo.id} variant="outline" className="text-xs">
                {geo.geography}
              </Badge>
            ))
          ) : (
            <span className="text-muted-foreground">None identified</span>
          )}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <ImpactSection icon={Users} title="Populations Served" isEmpty={impact.populations.length === 0}>
          <div className="flex flex-wrap gap-1">
            {impact.populations.map((pop) => (
              <Badge key={pop.id} variant="outline" className="text-xs">
                {pop.population}
              </Badge>
            ))}
          </div>
        </ImpactSection>

        <ImpactSection
          icon={Building2}
          title="Organizations Mentioned"
          isEmpty={impact.organizations.length === 0}
        >
          <ul className="space-y-1 text-sm">
            {impact.organizations.map((org) => (
              <li key={org.id} className="flex items-start justify-between gap-2">
                <span>{org.mention_text || org.agency_name}</span>
                {org.mention_role ? (
                  <Badge variant="secondary" className="shrink-0 text-xs">
                    {org.mention_role}
                  </Badge>
                ) : null}
              </li>
            ))}
          </ul>
        </ImpactSection>
      </div>

      <ImpactSection icon={BarChart3} title="Key Stats" isEmpty={impact.keyStats.length === 0}>
        <ul className="space-y-1 text-sm">
          {impact.keyStats.map((stat) => (
            <li key={stat.id} className="flex items-start justify-between gap-2">
              <span>{stat.stat}</span>
              {stat.confidence ? (
                <Badge variant={confidenceVariant(stat.confidence)} className="shrink-0 text-xs capitalize">
                  {stat.confidence}
                </Badge>
              ) : null}
            </li>
          ))}
        </ul>
      </ImpactSection>
    </div>
  );
}

function MatchedVerdictCard({ match }: { match: PressReleaseMatchAttempt }) {
  const winTitle = cleanText(match.win_title);
  const winDescription = cleanText(match.win_description);
  const rationale = cleanText(match.rationale);

  return (
    <div className="space-y-2 rounded-md border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ElementBadge match={match} />
          {matchConfidenceBadge(match.status, match.confidence)}
        </div>
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {match.matched_at ? new Date(match.matched_at).toLocaleDateString() : "Time n/a"}
        </span>
      </div>

      <div className="text-sm font-semibold">{winTitle || match.element_title || elementLabel(match)}</div>
      {winDescription ? <p className="text-sm text-muted-foreground">{winDescription}</p> : null}
      {rationale ? <p className="text-xs italic text-muted-foreground">{rationale}</p> : null}

      {match.evidence_snippets.length ? (
        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Quote className="mt-0.5 h-3 w-3 shrink-0" />
          <ul className="list-disc space-y-0.5 pl-3.5">
            {match.evidence_snippets.map((snippet, idx) => (
              <li key={idx}>{snippet}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function NonMatchRow({ match }: { match: PressReleaseMatchAttempt }) {
  const [expanded, setExpanded] = useState(false);
  const rationale = cleanText(match.rationale);
  const hasDetail = Boolean(rationale) || match.evidence_snippets.length > 0;

  return (
    <div className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
      <button
        type="button"
        className={cn("flex w-full items-center justify-between gap-2 text-left", !hasDetail && "cursor-default")}
        onClick={() => hasDetail && setExpanded((value) => !value)}
      >
        <span className="flex flex-wrap items-center gap-2">
          <ElementBadge match={match} />
          <span>{match.confidence ? `N/A · ${match.confidence} confidence` : "N/A"}</span>
        </span>
        {hasDetail ? (
          expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        ) : null}
      </button>
      {expanded ? (
        <div className="mt-2 space-y-1 border-t pt-2">
          {rationale ? <p>{rationale}</p> : null}
          {match.evidence_snippets.length ? (
            <ul className="list-disc space-y-0.5 pl-4">
              {match.evidence_snippets.map((snippet, idx) => (
                <li key={idx}>{snippet}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ObjectiveGroupBlock({ objective }: { objective: ObjectiveGroup }) {
  const [showNonMatches, setShowNonMatches] = useState(false);
  const matchCount = objective.matchVerdicts.length;
  const nonMatchCount = objective.nonMatchVerdicts.length;

  return (
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">
          {objective.objectiveNumber ? `${objective.objectiveNumber} · ` : ""}
          {objective.objectiveTitle}
        </div>
        <Badge variant="secondary" className="whitespace-nowrap text-xs">
          {matchCount} {pluralize(matchCount, "match", "matches")}
        </Badge>
      </div>

      <div className="space-y-2">
        {objective.matchVerdicts.map((match) => (
          <MatchedVerdictCard key={match.id} match={match} />
        ))}
      </div>

      {nonMatchCount > 0 ? (
        <div>
          <button
            type="button"
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => setShowNonMatches((value) => !value)}
          >
            {showNonMatches ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            {showNonMatches ? "Hide" : "Show"} {nonMatchCount} non-matching {pluralize(nonMatchCount, "evaluation")}
          </button>
          {showNonMatches ? (
            <div className="mt-2 space-y-1.5">
              {objective.nonMatchVerdicts.map((match) => (
                <NonMatchRow key={match.id} match={match} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function GoalGroupBlock({ goal }: { goal: GoalGroup }) {
  const matchedObjectives = goal.objectives.filter((objective) => objective.matchVerdicts.length > 0);
  if (matchedObjectives.length === 0) return null;

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
        {goal.goalNumber ? `${goal.goalNumber} · ` : ""}
        {goal.goalTitle}
      </h3>
      <div className="space-y-2">
        {matchedObjectives.map((objective) => (
          <ObjectiveGroupBlock key={objective.objectiveId} objective={objective} />
        ))}
      </div>
    </div>
  );
}

function NoMatchSection({ goals }: { goals: GoalGroup[] }) {
  const [expanded, setExpanded] = useState(false);

  const relevantGoals = goals
    .map((goal) => ({
      ...goal,
      objectives: goal.objectives.filter((objective) => objective.matchVerdicts.length === 0),
    }))
    .filter((goal) => goal.objectives.length > 0);

  const objectiveCount = relevantGoals.reduce((sum, goal) => sum + goal.objectives.length, 0);
  const evaluationCount = relevantGoals.reduce(
    (sum, goal) => sum + goal.objectives.reduce((inner, objective) => inner + objective.nonMatchVerdicts.length, 0),
    0
  );

  if (objectiveCount === 0) return null;

  return (
    <div className="rounded-lg border border-dashed bg-muted/10 p-3">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-muted-foreground hover:text-foreground"
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="flex items-center gap-1.5">
          {expanded ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          {objectiveCount} {pluralize(objectiveCount, "objective")} evaluated with no match ({evaluationCount}{" "}
          {pluralize(evaluationCount, "evaluation")})
        </span>
      </button>
      {expanded ? (
        <div className="mt-3 space-y-3">
          {relevantGoals.map((goal) => (
            <div key={goal.goalId} className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {goal.goalNumber ? `${goal.goalNumber} · ` : ""}
                {goal.goalTitle}
              </div>
              <div className="space-y-2 pl-2">
                {goal.objectives.map((objective) => (
                  <div key={objective.objectiveId} className="space-y-1.5">
                    <div className="text-xs font-medium text-foreground">
                      {objective.objectiveNumber ? `${objective.objectiveNumber} · ` : ""}
                      {objective.objectiveTitle}
                    </div>
                    <div className="space-y-1">
                      {objective.nonMatchVerdicts.map((match) => (
                        <NonMatchRow key={match.id} match={match} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// One consolidated card per press release: a unified impact summary up top,
// then every matched goal/objective/element expanded, with non-matches and
// n/a evaluations tucked behind toggles rather than shown as look-alike
// duplicate cards.
function PressReleaseWinCard({
  detail,
  matches,
}: {
  detail: PressReleaseDetail;
  matches: PressReleaseMatchAttempt[];
}) {
  const goals = useMemo(() => groupMatchesByGoal(matches), [matches]);
  const impact = useMemo(() => buildUnifiedImpact(matches), [matches]);
  const matchedGoals = goals.filter((goal) => goal.matchCount > 0);
  const totalMatches = matches.filter(isMatchStatus).length;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <a
          href={detail.url}
          target="_blank"
          rel="noreferrer"
          className="flex items-start gap-1.5 text-base font-semibold hover:underline"
        >
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          {detail.title}
        </a>
        <div className="text-xs text-muted-foreground">{formatDate(detail.published_at)}</div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">
          {totalMatches} {pluralize(totalMatches, "match", "matches")}
        </Badge>
        <Badge variant="outline">
          {matchedGoals.length} {pluralize(matchedGoals.length, "goal")} advanced
        </Badge>
      </div>

      <Separator />

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Impact Summary</h3>
        <UnifiedImpactSummary impact={impact} />
      </div>

      {matchedGoals.length > 0 ? (
        <>
          <Separator />
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Matched Goals &amp; Objectives
            </h3>
            {matchedGoals.map((goal) => (
              <GoalGroupBlock key={goal.goalId} goal={goal} />
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          No objectives were matched for this press release.
        </p>
      )}

      <NoMatchSection goals={goals} />
    </div>
  );
}

export default function PressReleaseReviewPanel({
  source,
  agencyName,
  agencyAbbreviation,
  selection,
  showBackLink = true,
  backHref = "/explore/press-releases",
  backLabel = "Back to press releases",
  className,
}: PressReleaseReviewPanelProps) {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const {
    query,
    matchQuery,
    showMatchesOnly,
    sortKey,
    sortDirection,
    detail: requestedDetail,
    detailId: requestedDetailId,
  } = pressReleaseReviewUrlState(searchParams);
  const requestedSource = useMemo(
    () => (source || agencyAbbreviation || agencyName || "").trim(),
    [agencyAbbreviation, agencyName, source]
  );

  const [loading, setLoading] = useState(true);
  const [sources, setSources] = useState<PressReleaseSourceSummary[]>([]);
  const [resolvedSource, setResolvedSource] = useState<string | null>(null);
  const [pressReleases, setPressReleases] = useState<PressReleaseListItem[]>([]);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<PressReleaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const selectionFilters = useMemo(() => {
    if (!selection) return { goalId: undefined, objectiveId: undefined, active: false };
    if (selection.type === "objective") {
      return { goalId: selection.goal.id, objectiveId: selection.objective.id, active: true };
    }
    if ("objective" in selection && selection.objective && selection.goal) {
      return { goalId: selection.goal.id, objectiveId: selection.objective.id, active: true };
    }
    if ("goal" in selection && selection.goal) {
      return { goalId: selection.goal.id, objectiveId: undefined, active: true };
    }
    return { goalId: undefined, objectiveId: undefined, active: false };
  }, [selection]);
  const requestKey = `${requestedSource}\u0000${selectionFilters.goalId ?? ""}\u0000${
    selectionFilters.objectiveId ?? ""
  }`;

  useEffect(() => {
    let cancelled = false;
    if (!requestedSource) return;
    setLoading(true);
    setLoadedRequestKey(null);
    setResolvedSource(null);
    setPressReleases([]);
    setDetail(null);
    setDetailLoading(false);

    (async () => {
      try {
        const sourcesData = await getPressReleaseSources();
        if (cancelled) return;
        setSources(sourcesData);

        const nextSource =
          resolveSourceKey(requestedSource, sourcesData) ||
          resolveSourceKey(agencyName || "", sourcesData) ||
          resolveSourceKey(agencyAbbreviation || "", sourcesData);
        setResolvedSource(nextSource);
        if (!nextSource) return;

        const pressReleasesResponse = await getPressReleases({
          source: nextSource,
          limit: 300,
          offset: 0,
          goal_id: selectionFilters.goalId,
          objective_id: selectionFilters.objectiveId,
        });
        if (cancelled) return;
        const items = pressReleasesResponse.data ?? [];
        setPressReleases(items);
        setLoadedRequestKey(requestKey);
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    requestKey,
    requestedSource,
    selectionFilters.goalId,
    selectionFilters.objectiveId,
  ]);

  const summary = useMemo(
    () => sources.find((item) => normalized(item.source) === normalized(resolvedSource || requestedSource)),
    [resolvedSource, requestedSource, sources]
  );

  const scopedSummary = useMemo(() => {
    if (!selectionFilters.active) {
      return {
        total: summary?.total ?? pressReleases.length,
        match_count: summary?.match_count ?? 0,
        nonmatch_count: summary?.nonmatch_count ?? 0,
      };
    }
    return pressReleases.reduce(
      (acc, item) => {
        acc.total += 1;
        acc.match_count += item.match_count ?? 0;
        acc.nonmatch_count += item.nonmatch_count ?? 0;
        return acc;
      },
      { total: 0, match_count: 0, nonmatch_count: 0 }
    );
  }, [pressReleases, selectionFilters.active, summary]);

  const filteredPressReleases = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = pressReleases.filter((pressRelease) => {
      if (showMatchesOnly && (pressRelease.match_count ?? 0) === 0) return false;
      return q ? pressRelease.title.toLowerCase().includes(q) : true;
    });

    const multiplier = sortDirection === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      const aHasMatch = (a.match_count ?? 0) > 0;
      const bHasMatch = (b.match_count ?? 0) > 0;
      if (aHasMatch !== bHasMatch) {
        return aHasMatch ? -1 : 1;
      }

      if (sortKey === "matches") {
        return ((a.match_count ?? 0) - (b.match_count ?? 0)) * multiplier;
      }
      if (sortKey === "published_at") {
        const aTime = a.published_at ? Date.parse(a.published_at) : 0;
        const bTime = b.published_at ? Date.parse(b.published_at) : 0;
        return (aTime - bTime) * multiplier;
      }
      return a.title.localeCompare(b.title) * multiplier;
    });
  }, [pressReleases, query, showMatchesOnly, sortDirection, sortKey]);

  const selected = useMemo(() => {
    if (requestedDetail !== null) {
      if (requestedDetailId === null) return null;
      return (
        filteredPressReleases.find(
          (pressRelease) => pressRelease.id === requestedDetailId
        ) ?? null
      );
    }
    return filteredPressReleases[0] ?? null;
  }, [
    filteredPressReleases,
    requestedDetail,
    requestedDetailId,
  ]);

  useEffect(() => {
    if (loadedRequestKey !== requestKey) return;
    if (requestedDetail === null) {
      const firstVisible = filteredPressReleases[0];
      if (firstVisible) {
        updateSearchParams(
          { detail: pressReleaseDetailParam(firstVisible.id) },
          { replace: true }
        );
      }
      return;
    }
    const isValid =
      requestedDetailId !== null &&
      filteredPressReleases.some(
        (pressRelease) => pressRelease.id === requestedDetailId
      );
    if (!isValid) {
      updateSearchParams({ detail: null }, { replace: true });
    }
  }, [
    loadedRequestKey,
    filteredPressReleases,
    requestKey,
    requestedDetail,
    requestedDetailId,
    updateSearchParams,
  ]);

  const selectedId = selected?.id;
  useEffect(() => {
    let cancelled = false;
    if (!selectedId) {
      setDetail(null);
      setDetailLoading(false);
      return;
    }

    setDetail(null);
    setDetailLoading(true);
    getPressReleaseDetail(selectedId, {
      goal_id: selectionFilters.goalId,
      objective_id: selectionFilters.objectiveId,
    })
      .then((nextDetail) => {
        if (!cancelled) setDetail(nextDetail);
      })
      .catch((error) => {
        if (!cancelled) console.error(error);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, selectionFilters.goalId, selectionFilters.objectiveId]);

  const filteredMatches = useMemo(() => {
    if (!detail) return [];
    const q = matchQuery.trim().toLowerCase();
    if (!q) return detail.matches;
    return detail.matches.filter((match) => {
      const haystack = [
        match.goal_number,
        match.goal_title,
        match.objective_number,
        match.objective_title,
        match.element_type,
        match.element_number,
        match.element_title,
        match.status,
        match.confidence,
        match.rationale,
        match.win_title,
        match.win_description,
        match.scope_tag,
        ...(match.evidence_snippets ?? []),
        ...(match.geographies ?? []).map((geo) => geo.geography),
        ...(match.populations ?? []).map((pop) => pop.population),
        ...(match.key_stats ?? []).map((stat) => stat.stat),
        ...(match.organization_mentions ?? []).map((org) => org.mention_text || org.agency_name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [detail, matchQuery]);

  function updateSort(nextKey: PressReleaseSortKey) {
    const nextDirection =
      sortKey === nextKey
        ? sortDirection === "asc"
          ? "desc"
          : "asc"
        : defaultPressReleaseSortDirection(nextKey);
    updateSearchParams({
      sort: nextKey === "matches" ? null : nextKey,
      dir:
        nextDirection === defaultPressReleaseSortDirection(nextKey)
          ? null
          : nextDirection,
    });
  }

  if (!requestedSource) {
    return (
      <div className={cn("mx-auto max-w-5xl space-y-6 p-6", className)}>
        <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          No agency is selected for press release review.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={cn("flex min-h-[60vh] items-center justify-center", className)}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!resolvedSource) {
    return (
      <div className={cn("mx-auto max-w-5xl space-y-6 p-6", className)}>
        <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          No press release source is available for {requestedSource}.
        </div>
      </div>
    );
  }

  return (
    <div className={cn("mx-auto max-w-7xl space-y-6 p-6", className)}>
      <div className="space-y-2 pt-4">
        {showBackLink ? (
          <Button asChild variant="ghost" className="-ml-3">
            <Link to={backHref}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {backLabel}
            </Link>
          </Button>
        ) : null}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold uppercase tracking-tight tracking-[0.03em] font-compressed">
              {resolvedSource || requestedSource || "Agency"}
            </h1>
            <p className="text-sm text-muted-foreground">
              Review extracted press releases and match attempts for this agency.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{scopedSummary.total} releases</Badge>
            <Badge variant="outline">{scopedSummary.match_count} matches</Badge>
            <Badge variant="outline">{scopedSummary.nonmatch_count} nonmatches</Badge>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="whitespace-nowrap">
              {showMatchesOnly ? "Matched Releases Only" : "All Press Releases"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              onClick={() =>
                updateSearchParams({ matched: null, detail: null })
              }
            >
              All Press Releases
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                updateSearchParams({ matched: "1", detail: null })
              }
            >
              Matched Releases Only
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="mt-4">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="relative max-w-lg flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => {
                      updateSearchParams(
                        { q: event.target.value, detail: null },
                        { replace: true }
                      );
                    }}
                    placeholder="Search press releases"
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="whitespace-nowrap">
                        Sort:{" "}
                        {sortKey === "matches"
                          ? "Matches"
                          : sortKey === "published_at"
                          ? "Published date"
                          : "Title"}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => updateSort("matches")}>
                        Matches
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => updateSort("published_at")}>
                        Published date
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => updateSort("title")}>Title</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button
                    variant="outline"
                    size="sm"
                    className="whitespace-nowrap"
                    onClick={() => updateSort(sortKey)}
                  >
                    <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />
                    {sortDirection === "asc" ? "Asc" : "Desc"}
                  </Button>
                </div>
              </div>
              <Card className="overflow-hidden">
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead className="w-[140px]">Published</TableHead>
                        <TableHead className="w-[120px] text-right">Matches</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPressReleases.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">
                            No press releases match this filter.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredPressReleases.map((pressRelease) => (
                          <TableRow
                            key={pressRelease.id}
                            className={selected?.id === pressRelease.id ? "bg-muted/40" : ""}
                          >
                            <TableCell className="align-middle">
                              <button
                                className="text-left text-sm font-medium hover:underline"
                                onClick={() => {
                                  updateSearchParams({
                                    detail: pressReleaseDetailParam(
                                      pressRelease.id
                                    ),
                                  });
                                }}
                              >
                                {pressRelease.title}
                              </button>

                              {/*  TODO: Showing the amount of attempts may not be useful? Verify later.
                              <div className="mt-1 text-xs text-muted-foreground">
                                {pressRelease.attempt_count} attempts
                              </div> */}
                            </TableCell>
                            <TableCell className="align-middle text-xs text-muted-foreground">
                              {formatDate(pressRelease.published_at)}
                            </TableCell>
                            <TableCell className="align-middle text-right">
                              <Badge
                                variant={pressRelease.match_count > 0 ? "secondary" : "outline"}
                                className="text-xs"
                              >
                                {pressRelease.match_count} {pluralize(pressRelease.match_count, "match", "matches")}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              <Card>
                <CardContent className="p-5 space-y-4">
                  {detailLoading ? (
                    <InlineLoadingSpinner className="size-4" />
                  ) : null}

                  {!detailLoading && !detail ? (
                    <p className="text-sm text-muted-foreground">
                      Select a press release to review match attempts.
                    </p>
                  ) : null}

                  {!detailLoading && detail ? (
                    <>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={matchQuery}
                          onChange={(event) => {
                            updateSearchParams(
                              { match_q: event.target.value },
                              { replace: true }
                            );
                          }}
                          placeholder="Search this press release's matches"
                          className="pl-9"
                        />
                      </div>

                      <Separator />

                      {detail.matches.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No match attempts recorded.</p>
                      ) : filteredMatches.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No match attempts match this filter.
                        </p>
                      ) : (
                        <PressReleaseWinCard key={detail.id} detail={detail} matches={filteredMatches} />
                      )}
                    </>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
