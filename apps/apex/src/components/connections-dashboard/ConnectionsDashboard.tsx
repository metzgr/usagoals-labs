import { useEffect, useMemo, useRef, useState } from "react";

import type {
  Goal,
  Objective,
  PlanConnectionListItem,
  PlanConnectionsResponse,
  PlanConnectionSourceType,
} from "@/api/client";
import { GoalSection } from "@/components/plan-dashboard/shared";
import { MeasureFolder } from "@/components/plan-dashboard/TrajectoriesSection";

import { ConnectionDetailSheet } from "./ConnectionDetailSheet";
import {
  connectionIdentity,
  connectionSourceAbbreviation,
  connectionSourceIdentity,
  connectionSourceLabel,
  connectionSourceOrganization,
  connectionSourceType,
  connectionSourceTypeLabel,
  connectionTargetIdentity,
} from "./connection-source";
import { ConnectionsSummary, connectionTypeLabel } from "./ConnectionsSummary";

const CONNECTION_GRID = "sm:[grid-template-columns:minmax(10rem,18rem)_minmax(0,1fr)]";

function normalizeConnectionSearchText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function naturalKey(number: string | null | undefined, title: string): string {
  return [number ?? "", title].join(" ").trim();
}

function naturalCompare(
  left: { number?: string | null; title: string },
  right: { number?: string | null; title: string }
): number {
  return naturalKey(left.number, left.title).localeCompare(
    naturalKey(right.number, right.title),
    undefined,
    { numeric: true, sensitivity: "base" }
  );
}

function latestPublishedAt(response: PlanConnectionsResponse): string | null {
  if (response.published_at) return response.published_at;
  const timestamps = (response.runs ?? [])
    .flatMap((run) => (run.published_at ? [run.published_at] : []))
    .sort();
  return timestamps.slice(-1)[0] ?? null;
}

export function connectionMatchesQuery(
  connection: PlanConnectionListItem,
  query: string
): boolean {
  const normalizedQuery = normalizeConnectionSearchText(query);
  if (!normalizedQuery) return true;
  const haystack = [
    connection.anchor_goal.number,
    connection.anchor_goal.title,
    connection.anchor_objective.number,
    connection.anchor_objective.title,
    connectionSourceLabel(connection),
    connectionSourceOrganization(connection),
    connectionSourceAbbreviation(connection),
    connectionSourceTypeLabel(connectionSourceType(connection)),
    connection.target.type,
    connection.target.number,
    connection.target.title,
    connection.summary,
    connection.connection_type,
    connectionTypeLabel(connection.connection_type),
    connection.confidence,
  ]
    .map(normalizeConnectionSearchText)
    .filter(Boolean)
    .join("\n");
  return haystack.includes(normalizedQuery);
}

interface ObjectiveGroup {
  objective: Objective;
  connections: PlanConnectionListItem[];
}

interface GoalGroup {
  goal: Goal;
  objectives: ObjectiveGroup[];
}

export interface ConnectionRollup {
  connection: PlanConnectionListItem;
  sourceIdentity: string;
  sourceLabel: string;
  sourceOrganization: string;
  connections: PlanConnectionListItem[];
  goalCount: number;
  objectiveCount: number;
}

export interface ConnectionPriorityScope {
  goalId?: number;
  objectiveId?: number;
}

export function connectionMatchesPriority(
  connection: PlanConnectionListItem,
  scope: ConnectionPriorityScope | null | undefined
): boolean {
  if (!scope) return true;
  if (scope.objectiveId != null) {
    return connection.anchor_objective.id === scope.objectiveId;
  }
  if (scope.goalId != null) {
    return connection.anchor_goal.id === scope.goalId;
  }
  return true;
}

export function connectionMatchesSourceType(
  connection: PlanConnectionListItem,
  sourceType: PlanConnectionSourceType | null | undefined
): boolean {
  return !sourceType || connectionSourceType(connection) === sourceType;
}

export function buildConnectionGroups(
  goals: Goal[],
  connections: PlanConnectionListItem[],
  query: string,
  priorityScope?: ConnectionPriorityScope | null,
  sourceType?: PlanConnectionSourceType | null
): GoalGroup[] {
  const connectionsByObjective = new Map<number, PlanConnectionListItem[]>();
  for (const connection of connections) {
    if (!connectionMatchesQuery(connection, query)) continue;
    if (!connectionMatchesPriority(connection, priorityScope)) continue;
    if (!connectionMatchesSourceType(connection, sourceType)) continue;
    const objectiveId = connection.anchor_objective.id;
    const existing = connectionsByObjective.get(objectiveId);
    if (existing) existing.push(connection);
    else connectionsByObjective.set(objectiveId, [connection]);
  }

  const seenObjectives = new Set<number>();
  return [...goals]
    .sort(naturalCompare)
    .map((goal) => ({
      goal,
      objectives: [...(goal.objectives ?? [])]
        .sort(naturalCompare)
        .flatMap((objective) => {
          if (seenObjectives.has(objective.id)) return [];
          seenObjectives.add(objective.id);
          const objectiveConnections = connectionsByObjective.get(objective.id) ?? [];
          if (objectiveConnections.length === 0) return [];
          return [
            {
              objective,
              // Preserve the API's reviewed display order within each objective.
              connections: objectiveConnections,
            },
          ];
        }),
    }))
    .filter((group) => group.objectives.length > 0);
}

/** Collapse objective-specific summaries into one row per connected target. */
export function buildConnectionRollups(
  connections: PlanConnectionListItem[]
): ConnectionRollup[] {
  const byTarget = new Map<
    string,
    ConnectionRollup & { goalIds: Set<number>; objectiveIds: Set<number> }
  >();

  for (const connection of connections) {
    const key = connectionTargetIdentity(connection);
    let rollup = byTarget.get(key);
    if (!rollup) {
      rollup = {
        connection,
        sourceIdentity: connectionSourceIdentity(connection),
        sourceLabel: connectionSourceLabel(connection),
        sourceOrganization: connectionSourceOrganization(connection),
        connections: [],
        goalCount: 0,
        objectiveCount: 0,
        goalIds: new Set<number>(),
        objectiveIds: new Set<number>(),
      };
      byTarget.set(key, rollup);
    }
    rollup.connections.push(connection);
    rollup.goalIds.add(connection.anchor_goal.id);
    rollup.objectiveIds.add(connection.anchor_objective.id);
  }

  return [...byTarget.values()].map(({ goalIds, objectiveIds, ...rollup }) => ({
    ...rollup,
    goalCount: goalIds.size,
    objectiveCount: objectiveIds.size,
  }));
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function ConnectionTable({
  connections,
  onSelect,
}: {
  connections: PlanConnectionListItem[];
  onSelect: (
    connection: PlanConnectionListItem,
    opener: HTMLButtonElement
  ) => void;
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md bg-muted/60">
      <div className={`hidden gap-x-6 px-5 pb-1.5 pt-2 sm:grid ${CONNECTION_GRID}`}>
        {["Source", "Connection"].map((label) => (
          <span key={label} className="text-[13px] font-medium leading-5 text-foreground">
            {label}
          </span>
        ))}
      </div>
      <div className="divide-y divide-border/60 border-t border-taupe-400/60">
        {connections.map((connection) => (
          <button
            key={connectionIdentity(connection)}
            type="button"
            className={`group/connection grid w-full gap-x-6 gap-y-2 px-5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${CONNECTION_GRID}`}
            onClick={(event) => onSelect(connection, event.currentTarget)}
            aria-label={`Open connection from ${connectionSourceLabel(connection)}: ${connection.summary}`}
          >
            <span className="min-w-0">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:hidden">
                Source
              </span>
              <span className="block text-[13px] font-medium leading-5 text-foreground">
                {connectionSourceLabel(connection)}
              </span>
              <span className="-mt-0.5 block truncate text-xs leading-5 text-muted-foreground">
                {connectionSourceOrganization(connection)}
              </span>
            </span>
            <span className="relative min-w-0">
              <span
                aria-hidden="true"
                className="absolute -bottom-3 -left-3 -top-3 hidden w-px bg-border/60 sm:block"
              />
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:hidden">
                Connection
              </span>
              <span className="block max-w-xl text-[15px] font-medium leading-5 text-foreground decoration-1 underline-offset-4 group-hover/connection:underline">
                {connection.summary}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function FlatConnectionTable({
  connections,
  onSelect,
}: {
  connections: PlanConnectionListItem[];
  onSelect: (
    connection: PlanConnectionListItem,
    opener: HTMLButtonElement
  ) => void;
}) {
  const rollups = buildConnectionRollups(connections);

  return (
    <div className="min-w-0 overflow-hidden rounded-md bg-muted/60">
      <div className={`hidden gap-x-6 px-5 pb-1.5 pt-2 sm:grid ${CONNECTION_GRID}`}>
        {["Source", "Connection"].map((label) => (
          <span key={label} className="text-[13px] font-medium leading-5 text-foreground">
            {label}
          </span>
        ))}
      </div>
      <div className="divide-y divide-border/60 border-t border-taupe-400/60">
        {rollups.map((rollup) => (
          <button
            key={connectionIdentity(rollup.connection)}
            type="button"
            className={`group/connection grid w-full gap-x-6 gap-y-2 px-5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${CONNECTION_GRID}`}
            onClick={(event) => onSelect(rollup.connection, event.currentTarget)}
            aria-label={`Open connection from ${rollup.sourceLabel}: ${rollup.connection.summary}`}
          >
            <span className="min-w-0">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:hidden">
                Source
              </span>
              <span className="block text-[13px] font-medium leading-5 text-foreground">
                {rollup.sourceLabel}
              </span>
              <span className="-mt-0.5 block truncate text-xs leading-5 text-muted-foreground">
                {rollup.sourceOrganization}
              </span>
            </span>
            <span className="relative min-w-0">
              <span
                aria-hidden="true"
                className="absolute -bottom-3 -left-3 -top-3 hidden w-px bg-border/60 sm:block"
              />
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:hidden">
                Connection
              </span>
              <span className="block max-w-xl text-[15px] font-medium leading-5 text-foreground decoration-1 underline-offset-4 group-hover/connection:underline">
                {rollup.connection.summary}
              </span>
              <span className="mt-[3px] flex flex-wrap gap-3 text-[11px] font-medium text-muted-foreground">
                <span>{countLabel(rollup.goalCount, "goal")}</span>
                <span>{countLabel(rollup.objectiveCount, "objective")}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The accepted connection set, organized by the matching anchor-plan goals
 * and objectives. Empty folders are omitted so the view stays decision-focused.
 */
export function ConnectionsDashboard({
  goals,
  response,
  query,
  priorityScope,
  sourceType,
  groupByGoal,
  onGroupByGoalChange,
  selectedConnectionKey,
  onSelectedConnectionKeyChange,
}: {
  goals: Goal[];
  response: PlanConnectionsResponse;
  query: string;
  priorityScope?: ConnectionPriorityScope | null;
  sourceType?: PlanConnectionSourceType | null;
  groupByGoal?: boolean;
  onGroupByGoalChange?: (groupByGoal: boolean) => void;
  selectedConnectionKey?: string | null;
  onSelectedConnectionKeyChange?: (key: string | null) => void;
}) {
  const [localSelected, setLocalSelected] = useState<PlanConnectionListItem | null>(null);
  const [localByObjective, setLocalByObjective] = useState(true);
  const focusReturnRef = useRef<HTMLButtonElement | null>(null);
  const selectionControlled = selectedConnectionKey !== undefined;
  const groupingControlled = groupByGoal !== undefined;
  const selected = selectionControlled
    ? response.connections.find(
        (connection) => connectionIdentity(connection) === selectedConnectionKey
      ) ?? null
    : localSelected;
  const byObjective = groupingControlled ? groupByGoal : localByObjective;
  const selectConnection = (
    connection: PlanConnectionListItem | null,
    opener?: HTMLButtonElement
  ) => {
    if (opener) focusReturnRef.current = opener;
    if (selectionControlled) {
      onSelectedConnectionKeyChange?.(
        connection ? connectionIdentity(connection) : null
      );
    } else {
      setLocalSelected(connection);
    }
  };
  // This URL-controlled sheet has no Radix trigger to restore automatically.
  useEffect(() => {
    if (selected || !focusReturnRef.current) return;
    const opener = focusReturnRef.current;
    focusReturnRef.current = null;
    const frame = window.requestAnimationFrame(() => {
      if (opener.isConnected) opener.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selected]);
  const setGrouping = (next: boolean) => {
    if (groupingControlled) onGroupByGoalChange?.(next);
    else setLocalByObjective(next);
  };
  useEffect(() => {
    if (
      selectionControlled &&
      selectedConnectionKey &&
      !selected
    ) {
      onSelectedConnectionKeyChange?.(null);
    }
  }, [
    onSelectedConnectionKeyChange,
    selected,
    selectedConnectionKey,
    selectionControlled,
  ]);
  const groups = useMemo(
    () =>
      buildConnectionGroups(
        goals,
        response.connections,
        query,
        priorityScope,
        sourceType
      ),
    [goals, priorityScope, query, response.connections, sourceType]
  );
  const visibleConnections = groups.flatMap((group) =>
    group.objectives.flatMap((objective) => objective.connections)
  );
  const publishedAt = latestPublishedAt(response);

  return (
    <section
      aria-label={byObjective ? "Connections by goal" : "Connections list"}
      className="flex w-full flex-col gap-8 px-6 py-6 sm:px-10"
    >
      <ConnectionsSummary
        connections={visibleConnections}
        goals={goals}
        priorityScope={priorityScope}
      />

      <div className="flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {publishedAt ? (
            <p className="text-xs text-muted-foreground">
              As of {new Date(publishedAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          ) : (
            <span />
          )}
          <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
            <span>By goal</span>
            <button
              type="button"
              role="switch"
              aria-checked={byObjective}
              data-state={byObjective ? "checked" : "unchecked"}
              value="on"
              className="peer inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input"
              aria-label="By goal"
              onClick={() => setGrouping(!byObjective)}
            >
              <span
                data-state={byObjective ? "checked" : "unchecked"}
                className="pointer-events-none block size-3 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-3 data-[state=unchecked]:translate-x-0"
              />
            </button>
          </label>
        </header>

        {groups.length === 0 ? (
          <p role="status" className="py-16 text-center text-sm text-muted-foreground">
            {query.trim() || priorityScope || sourceType
              ? "No connections match the current filters."
              : "No published connections for this plan."}
          </p>
        ) : byObjective ? (
          groups.map((group, groupIndex) => (
            <GoalSection key={group.goal.id} goal={group.goal}>
              {group.objectives.map(({ objective, connections }, objectiveIndex) => (
                <MeasureFolder
                  key={objective.id}
                  alwaysOutlined={
                    (groupIndex === 0 && objectiveIndex === 0) ||
                    (groupIndex === groups.length - 1 &&
                      objectiveIndex === group.objectives.length - 1)
                  }
                  label={
                    <span className="-mb-[2px] flex min-w-0 items-baseline font-cond text-xs uppercase leading-none tracking-[0.02em] text-muted-foreground">
                      {objective.number ? (
                        <span className="mr-[6px] shrink-0 font-medium">{objective.number}</span>
                      ) : null}
                      <span className="truncate font-semibold">{objective.title}</span>
                    </span>
                  }
                >
                  <ConnectionTable connections={connections} onSelect={selectConnection} />
                </MeasureFolder>
              ))}
            </GoalSection>
          ))
        ) : (
          <div className="border-t-[3px] border-foreground pt-[18px]">
            {/* Match the objective folder's 1px border + 14px inline padding. */}
            <div className="px-[15px]">
              <FlatConnectionTable
                connections={visibleConnections}
                onSelect={selectConnection}
              />
            </div>
          </div>
        )}
      </div>

      <ConnectionDetailSheet
        connection={selected}
        onOpenChange={(open) => {
          if (!open) selectConnection(null);
        }}
      />
    </section>
  );
}
