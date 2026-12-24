import type { Goal, PlanConnectionListItem } from "@/api/client";
import { StatTile } from "@/components/plan-dashboard/HeadlineBand";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ConnectionPriorityScope } from "./ConnectionsDashboard";
import { connectionSourceIdentity } from "./connection-source";

const TYPE_LABELS: Record<string, string> = {
  explicit_alignment: "Explicit alignment",
  dependency_or_enabler: "Dependency or enabler",
  complementary_delivery: "Complementary delivery",
  shared_capability_or_data: "Shared capability or data",
  transferable_practice: "Transferable practice",
  coordination_or_overlap_risk: "Coordination or overlap risk",
  unspecified: "Unspecified",
};

function normalizeType(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_") || "unspecified";
}

export function connectionTypeLabel(value: string): string {
  const normalized = normalizeType(value);
  const words = normalized.replace(/_+/g, " ");
  return TYPE_LABELS[normalized] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

export function buildConnectionsSummary(
  connections: PlanConnectionListItem[],
  goals: Goal[],
  priorityScope?: ConnectionPriorityScope | null
) {
  const objectiveIds = new Set(
    goals
      .filter((goal) => priorityScope?.goalId == null || goal.id === priorityScope.goalId)
      .flatMap((goal) =>
        (goal.objectives ?? [])
          .filter(
            (objective) =>
              priorityScope?.objectiveId == null || objective.id === priorityScope.objectiveId
          )
          .map((objective) => objective.id)
      )
  );
  const connectedObjectiveCount = new Set(
    connections
      .map((connection) => connection.anchor_objective.id)
      .filter((objectiveId) => objectiveIds.has(objectiveId))
  ).size;

  return {
    total: connections.length,
    sourceCount: new Set(connections.map(connectionSourceIdentity)).size,
    connectedObjectiveCount,
    objectiveCount: objectiveIds.size,
    objectiveCoverage:
      objectiveIds.size > 0
        ? Math.round((connectedObjectiveCount / objectiveIds.size) * 100)
        : 0,
  };
}

export function ConnectionsSummary({
  connections,
  goals,
  priorityScope,
}: {
  connections: PlanConnectionListItem[];
  goals: Goal[];
  priorityScope?: ConnectionPriorityScope | null;
}) {
  const summary = buildConnectionsSummary(connections, goals, priorityScope);

  return (
    <TooltipProvider delayDuration={150}>
      <section
        aria-label="Connection summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <StatTile
          label="Connections"
          value={String(summary.total)}
          description="Accepted connections in the current view."
        />
        <StatTile
          label="Sources"
          value={String(summary.sourceCount)}
          description="Distinct sources represented by connections in the current view."
        />
        <StatTile
          label="Strategy Coverage"
          value={`${summary.objectiveCoverage}%`}
          description={`${summary.connectedObjectiveCount} of ${summary.objectiveCount} plan objectives ${summary.connectedObjectiveCount === 1 ? "has" : "have"} connections in the current view.`}
        />
      </section>
    </TooltipProvider>
  );
}
