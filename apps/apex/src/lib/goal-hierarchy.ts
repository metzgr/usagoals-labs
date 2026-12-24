import type { Goal, Objective, StrategicPlanElement } from "@/api/client";

export type GoalParent =
  | { type: "goal"; goal: Goal }
  | { type: "objective"; goal?: Goal; objective: Objective }
  | {
      type: "element";
      goal?: Goal;
      objective?: Objective;
      element: StrategicPlanElement;
    };

export interface GoalHierarchy {
  allGoals: Goal[];
  /** Goals declared directly beneath the strategic plan. */
  topLevelGoals: Goal[];
  /** Goals with any declared parent, whether or not that parent resolved. */
  attachedGoals: Goal[];
  /**
   * Display-safe roots. Unlike topLevelGoals, this includes goals whose
   * declared parent is absent from a partial API response.
   */
  rootGoals: Goal[];
  goalsById: Map<number, Goal>;
  objectivesById: Map<number, Objective>;
  elementsById: Map<number, StrategicPlanElement>;
  ownerGoalByObjectiveId: Map<number, Goal>;
  ownerGoalByElementId: Map<number, Goal>;
  ownerObjectiveByElementId: Map<number, Objective>;
  attachedByGoalId: Map<number, Goal[]>;
  attachedByObjectiveId: Map<number, Goal[]>;
  attachedByElementId: Map<number, Goal[]>;
}

export type GoalLikeNode =
  | {
      kind: "goal";
      key: `goal:${number}`;
      goal: Goal;
    }
  | {
      kind: "element";
      key: `element:${number}`;
      element: StrategicPlanElement;
    };

function goalOrder(left: Goal, right: Goal): number {
  const leftSequence = left.sequence ?? Number.MAX_SAFE_INTEGER;
  const rightSequence = right.sequence ?? Number.MAX_SAFE_INTEGER;
  if (leftSequence !== rightSequence) return leftSequence - rightSequence;
  const numberOrder = (left.number || "").localeCompare(right.number || "", undefined, {
    numeric: true,
  });
  if (numberOrder !== 0) return numberOrder;
  return left.id - right.id;
}

function pushAttached(map: Map<number, Goal[]>, parentId: number | undefined, goal: Goal) {
  if (parentId == null) return;
  const goals = map.get(parentId) || [];
  goals.push(goal);
  map.set(parentId, goals);
}

function walkElements(
  elements: StrategicPlanElement[],
  goal: Goal | undefined,
  objective: Objective | undefined,
  hierarchy: Pick<
    GoalHierarchy,
    "elementsById" | "ownerGoalByElementId" | "ownerObjectiveByElementId"
  >
) {
  for (const element of elements) {
    hierarchy.elementsById.set(element.id, element);
    if (goal) hierarchy.ownerGoalByElementId.set(element.id, goal);
    if (objective) hierarchy.ownerObjectiveByElementId.set(element.id, objective);
    walkElements(element.children || [], goal, objective, hierarchy);
  }
}

function hasDeclaredParent(goal: Goal): boolean {
  return (
    goal.parent_goal_id != null ||
    goal.parent_objective_id != null ||
    goal.parent_plan_element_id != null
  );
}

/**
 * Build display/navigation indexes from the API's flat all-goal collection.
 * A goal with an unresolved parent is retained as a root so partial API
 * responses cannot silently hide corpus records.
 */
export function buildGoalHierarchy(
  goals: Goal[],
  documentElements: StrategicPlanElement[] = []
): GoalHierarchy {
  const allGoals = [...goals].sort(goalOrder);
  const hierarchy: GoalHierarchy = {
    allGoals,
    topLevelGoals: allGoals.filter((goal) => !hasDeclaredParent(goal)),
    attachedGoals: allGoals.filter(hasDeclaredParent),
    rootGoals: [],
    goalsById: new Map(allGoals.map((goal) => [goal.id, goal])),
    objectivesById: new Map(),
    elementsById: new Map(),
    ownerGoalByObjectiveId: new Map(),
    ownerGoalByElementId: new Map(),
    ownerObjectiveByElementId: new Map(),
    attachedByGoalId: new Map(),
    attachedByObjectiveId: new Map(),
    attachedByElementId: new Map(),
  };

  for (const goal of allGoals) {
    for (const objective of goal.objectives || []) {
      hierarchy.objectivesById.set(objective.id, objective);
      hierarchy.ownerGoalByObjectiveId.set(objective.id, goal);
      walkElements(objective.plan_elements || [], goal, objective, hierarchy);
    }
    walkElements(goal.plan_elements || [], goal, undefined, hierarchy);
  }
  walkElements(documentElements, undefined, undefined, hierarchy);

  for (const goal of allGoals) {
    const hasResolvedParent =
      (goal.parent_goal_id != null && hierarchy.goalsById.has(goal.parent_goal_id)) ||
      (goal.parent_objective_id != null && hierarchy.objectivesById.has(goal.parent_objective_id)) ||
      (goal.parent_plan_element_id != null &&
        hierarchy.elementsById.has(goal.parent_plan_element_id));

    if (!hasResolvedParent) hierarchy.rootGoals.push(goal);
    pushAttached(hierarchy.attachedByGoalId, goal.parent_goal_id, goal);
    pushAttached(hierarchy.attachedByObjectiveId, goal.parent_objective_id, goal);
    pushAttached(hierarchy.attachedByElementId, goal.parent_plan_element_id, goal);
  }

  for (const map of [
    hierarchy.attachedByGoalId,
    hierarchy.attachedByObjectiveId,
    hierarchy.attachedByElementId,
  ]) {
    for (const attached of map.values()) attached.sort(goalOrder);
  }

  return hierarchy;
}

export function parentForGoal(hierarchy: GoalHierarchy, goal: Goal): GoalParent | undefined {
  if (goal.parent_goal_id != null) {
    const parent = hierarchy.goalsById.get(goal.parent_goal_id);
    if (parent) return { type: "goal", goal: parent };
  }
  if (goal.parent_objective_id != null) {
    const objective = hierarchy.objectivesById.get(goal.parent_objective_id);
    if (objective) {
      return {
        type: "objective",
        goal: hierarchy.ownerGoalByObjectiveId.get(objective.id),
        objective,
      };
    }
  }
  if (goal.parent_plan_element_id != null) {
    const element = hierarchy.elementsById.get(goal.parent_plan_element_id);
    if (element) {
      return {
        type: "element",
        goal: hierarchy.ownerGoalByElementId.get(element.id),
        objective: hierarchy.ownerObjectiveByElementId.get(element.id),
        element,
      };
    }
  }
  return undefined;
}

/**
 * Resolve an attached Goal to the plan-level Goal that owns its branch.
 * Document-level attachments and unresolved parents intentionally return
 * undefined because they do not belong in plan-level Goal coverage.
 */
export function topLevelGoalForGoal(
  hierarchy: GoalHierarchy,
  goal: Goal
): Goal | undefined {
  let current = hierarchy.goalsById.get(goal.id) || goal;
  const seen = new Set<number>();

  while (!seen.has(current.id)) {
    seen.add(current.id);
    if (!hasDeclaredParent(current)) return current;
    const parent = parentForGoal(hierarchy, current);
    if (!parent?.goal) return undefined;
    current = parent.goal;
  }

  return undefined;
}

export function attachedGoalsForGoal(hierarchy: GoalHierarchy, goalId: number): Goal[] {
  return hierarchy.attachedByGoalId.get(goalId) || [];
}

export function attachedGoalsForObjective(
  hierarchy: GoalHierarchy,
  objectiveId: number
): Goal[] {
  return hierarchy.attachedByObjectiveId.get(objectiveId) || [];
}

export function attachedGoalsForElement(
  hierarchy: GoalHierarchy,
  elementId: number
): Goal[] {
  return hierarchy.attachedByElementId.get(elementId) || [];
}

function isSubgoalElement(element: StrategicPlanElement): boolean {
  return element.element_type.trim().toLowerCase() === "subgoal";
}

function goalLikeNodeOrder(left: GoalLikeNode, right: GoalLikeNode): number {
  const leftValue = left.kind === "goal" ? left.goal : left.element;
  const rightValue = right.kind === "goal" ? right.goal : right.element;
  const sequenceOrder =
    (leftValue.sequence ?? Number.MAX_SAFE_INTEGER) -
    (rightValue.sequence ?? Number.MAX_SAFE_INTEGER);
  if (sequenceOrder !== 0) return sequenceOrder;
  const numberOrder = (leftValue.number || "").localeCompare(
    rightValue.number || "",
    undefined,
    { numeric: true }
  );
  if (numberOrder !== 0) return numberOrder;
  return left.key.localeCompare(right.key, undefined, { numeric: true });
}

function goalLikeGoal(goal: Goal): GoalLikeNode {
  return { kind: "goal", key: `goal:${goal.id}`, goal };
}

function goalLikeElement(element: StrategicPlanElement): GoalLikeNode {
  return { kind: "element", key: `element:${element.id}`, element };
}

function uniqueGoalLikeNodes(nodes: GoalLikeNode[]): GoalLikeNode[] {
  return [...new Map(nodes.map((node) => [node.key, node])).values()].sort(
    goalLikeNodeOrder
  );
}

/**
 * Return the standardized plan-wide subgoal population.
 *
 * "Subgoal" is a derived hierarchy concept: it includes every explicit
 * subgoal element and every Goal row with a declared parent. Typed keys keep
 * records from the two tables distinct even when their numeric IDs coincide.
 */
export function standardizedSubgoals(hierarchy: GoalHierarchy): GoalLikeNode[] {
  return uniqueGoalLikeNodes([
    ...[...hierarchy.elementsById.values()]
      .filter(isSubgoalElement)
      .map(goalLikeElement),
    ...hierarchy.attachedGoals.map(goalLikeGoal),
  ]);
}

/**
 * Return goal-like records immediately beneath an objective. A Goal attached
 * beneath one of the objective's subgoal elements is intentionally not
 * included until that element is opened.
 */
export function directGoalLikeChildrenForObjective(
  hierarchy: GoalHierarchy,
  objective: Objective
): GoalLikeNode[] {
  return uniqueGoalLikeNodes([
    ...(objective.plan_elements || []).filter(isSubgoalElement).map(goalLikeElement),
    ...attachedGoalsForObjective(hierarchy, objective.id).map(goalLikeGoal),
  ]);
}

/** Return goal-like records immediately beneath a plan element. */
export function directGoalLikeChildrenForElement(
  hierarchy: GoalHierarchy,
  element: StrategicPlanElement
): GoalLikeNode[] {
  return uniqueGoalLikeNodes([
    ...(element.children || []).filter(isSubgoalElement).map(goalLikeElement),
    ...attachedGoalsForElement(hierarchy, element.id).map(goalLikeGoal),
  ]);
}

/** Return goal-like records immediately beneath a Goal row. */
export function directGoalLikeChildrenForGoal(
  hierarchy: GoalHierarchy,
  goal: Goal
): GoalLikeNode[] {
  return uniqueGoalLikeNodes([
    ...(goal.plan_elements || []).filter(isSubgoalElement).map(goalLikeElement),
    ...attachedGoalsForGoal(hierarchy, goal.id).map(goalLikeGoal),
  ]);
}

function attachedWithinElements(hierarchy: GoalHierarchy, elements: StrategicPlanElement[]): Goal[] {
  return elements.flatMap((element) => [
    ...attachedGoalsForElement(hierarchy, element.id),
    ...attachedWithinElements(hierarchy, element.children || []),
  ]);
}

export function directlyAttachedGoalsWithinObjective(
  hierarchy: GoalHierarchy,
  objective: Objective
): Goal[] {
  return [
    ...attachedGoalsForObjective(hierarchy, objective.id),
    ...attachedWithinElements(hierarchy, objective.plan_elements || []),
  ];
}

export function descendantGoalsForGoal(hierarchy: GoalHierarchy, goal: Goal): Goal[] {
  const result: Goal[] = [];
  const seen = new Set<number>();
  const visit = (candidate: Goal) => {
    if (seen.has(candidate.id)) return;
    seen.add(candidate.id);
    result.push(candidate);
    const children = [
      ...attachedGoalsForGoal(hierarchy, candidate.id),
      ...attachedWithinElements(hierarchy, candidate.plan_elements || []),
      ...(candidate.objectives || []).flatMap((objective) =>
        directlyAttachedGoalsWithinObjective(hierarchy, objective)
      ),
    ];
    children.forEach(visit);
  };
  visit(goal);
  return result;
}

export function descendantGoalIdsForObjective(
  hierarchy: GoalHierarchy,
  objective: Objective
): Set<number> {
  return new Set(
    directlyAttachedGoalsWithinObjective(hierarchy, objective).flatMap((goal) =>
      descendantGoalsForGoal(hierarchy, goal).map((candidate) => candidate.id)
    )
  );
}

export function descendantGoalIdsForElement(
  hierarchy: GoalHierarchy,
  element: StrategicPlanElement
): Set<number> {
  return new Set(
    [
      ...attachedGoalsForElement(hierarchy, element.id),
      ...attachedWithinElements(hierarchy, element.children || []),
    ].flatMap((goal) =>
      descendantGoalsForGoal(hierarchy, goal).map((candidate) => candidate.id)
    )
  );
}
