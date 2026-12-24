import { describe, expect, it } from "vitest";

import type { Goal, Objective, StrategicPlanElement } from "@/api/client";
import {
  attachedGoalsForElement,
  attachedGoalsForObjective,
  buildGoalHierarchy,
  descendantGoalIdsForObjective,
  descendantGoalsForGoal,
  directGoalLikeChildrenForElement,
  directGoalLikeChildrenForGoal,
  directGoalLikeChildrenForObjective,
  parentForGoal,
  standardizedSubgoals,
  topLevelGoalForGoal,
} from "./goal-hierarchy";

function goal(id: number, overrides: Partial<Goal> = {}): Goal {
  return { id, number: String(id), title: `Goal ${id}`, objectives: [], ...overrides };
}

describe("buildGoalHierarchy", () => {
  it("keeps all goals flat for counts while separating root and attached goals", () => {
    const performanceGoal: StrategicPlanElement = {
      id: 30,
      document_id: 1,
      objective_id: 20,
      element_type: "subgoal",
      agency_label: "Performance Goal",
      title: "Improve delivery",
    };
    const objective: Objective = {
      id: 20,
      goal_id: 10,
      number: "1.1",
      title: "Deliver results",
      measures: [],
      plan_elements: [performanceGoal],
    };
    const root = goal(10, { objectives: [objective] });
    const objectiveAttached = goal(40, { parent_objective_id: 20, sequence: 2 });
    const elementAttached = goal(50, { parent_plan_element_id: 30, sequence: 1 });

    const hierarchy = buildGoalHierarchy([elementAttached, root, objectiveAttached]);

    expect(hierarchy.allGoals.map((item) => item.id)).toEqual([50, 40, 10]);
    expect(hierarchy.topLevelGoals.map((item) => item.id)).toEqual([10]);
    expect(hierarchy.attachedGoals.map((item) => item.id)).toEqual([50, 40]);
    expect(hierarchy.rootGoals.map((item) => item.id)).toEqual([10]);
    expect(attachedGoalsForObjective(hierarchy, 20).map((item) => item.id)).toEqual([40]);
    expect(attachedGoalsForElement(hierarchy, 30).map((item) => item.id)).toEqual([50]);
    expect(parentForGoal(hierarchy, elementAttached)).toMatchObject({
      type: "element",
      goal: { id: 10 },
      objective: { id: 20 },
      element: { id: 30 },
    });
    expect(topLevelGoalForGoal(hierarchy, root)).toBe(root);
    expect(topLevelGoalForGoal(hierarchy, objectiveAttached)).toBe(root);
    expect(topLevelGoalForGoal(hierarchy, elementAttached)).toBe(root);
    expect(descendantGoalsForGoal(hierarchy, root).map((item) => item.id)).toEqual([
      10,
      40,
      50,
    ]);
    expect([...descendantGoalIdsForObjective(hierarchy, objective)]).toEqual([40, 50]);
  });

  it("keeps an unresolved attached goal visible without treating it as plan-level", () => {
    const orphan = goal(2, { parent_objective_id: 999 });
    const hierarchy = buildGoalHierarchy([orphan]);

    expect(hierarchy.topLevelGoals).toEqual([]);
    expect(hierarchy.attachedGoals).toEqual([orphan]);
    expect(hierarchy.rootGoals).toEqual([orphan]);
    expect(standardizedSubgoals(hierarchy)).toEqual([
      { kind: "goal", key: "goal:2", goal: orphan },
    ]);
    expect(parentForGoal(hierarchy, orphan)).toBeUndefined();
    expect(topLevelGoalForGoal(hierarchy, orphan)).toBeUndefined();
  });

  it("supports goals attached to another goal", () => {
    const root = goal(1);
    const child = goal(2, { parent_goal_id: 1 });
    const grandchild = goal(3, { parent_goal_id: 2 });
    const hierarchy = buildGoalHierarchy([root, grandchild, child]);

    expect(hierarchy.rootGoals).toEqual([root]);
    expect(descendantGoalsForGoal(hierarchy, root).map((item) => item.id)).toEqual([1, 2, 3]);
    expect(directGoalLikeChildrenForGoal(hierarchy, root)).toEqual([
      { kind: "goal", key: "goal:2", goal: child },
    ]);
  });

  it("treats a DOL-shaped performance goal and nested APG as two subgoals", () => {
    const performanceGoal: StrategicPlanElement = {
      id: 30,
      document_id: 1,
      objective_id: 20,
      element_type: "subgoal",
      agency_label: "Performance Goal",
      title: "Expand apprenticeship as a pathway to employment",
      sequence: 1,
    };
    const objective: Objective = {
      id: 20,
      goal_id: 10,
      number: "1.2",
      title: "Support apprenticeship",
      measures: [],
      plan_elements: [performanceGoal],
    };
    const root = goal(10, { objectives: [objective] });
    const agencyPriorityGoal = goal(40, {
      alias: "Agency Priority Goal",
      parent_plan_element_id: 30,
      sequence: 1,
    });

    const hierarchy = buildGoalHierarchy([root, agencyPriorityGoal]);

    expect(hierarchy.topLevelGoals).toEqual([root]);
    expect(standardizedSubgoals(hierarchy).map((node) => node.key)).toEqual([
      "element:30",
      "goal:40",
    ]);
    expect(directGoalLikeChildrenForObjective(hierarchy, objective)).toEqual([
      { kind: "element", key: "element:30", element: performanceGoal },
    ]);
    expect(directGoalLikeChildrenForElement(hierarchy, performanceGoal)).toEqual([
      { kind: "goal", key: "goal:40", goal: agencyPriorityGoal },
    ]);
  });

  it("includes a Goal attached directly to an objective as its direct subgoal", () => {
    const objective: Objective = {
      id: 20,
      goal_id: 10,
      number: "1.1",
      title: "Deliver results",
      measures: [],
      plan_elements: [],
    };
    const root = goal(10, { objectives: [objective] });
    const agencyPriorityGoal = goal(40, {
      alias: "Agency Priority Goal",
      parent_objective_id: 20,
    });
    const hierarchy = buildGoalHierarchy([root, agencyPriorityGoal]);

    expect(directGoalLikeChildrenForObjective(hierarchy, objective)).toEqual([
      { kind: "goal", key: "goal:40", goal: agencyPriorityGoal },
    ]);
    expect(standardizedSubgoals(hierarchy).map((node) => node.key)).toEqual([
      "goal:40",
    ]);
  });

  it("indexes and counts document-level subgoal element trees", () => {
    const nested: StrategicPlanElement = {
      id: 31,
      document_id: 1,
      parent_element_id: 30,
      element_type: "subgoal",
      agency_label: "Stewardship Objective",
      title: "Nested stewardship objective",
      sequence: 1,
    };
    const documentSubgoal: StrategicPlanElement = {
      id: 30,
      document_id: 1,
      element_type: "subgoal",
      agency_label: "Stewardship Objective",
      title: "Plan-level stewardship objective",
      sequence: 1,
      children: [nested],
    };

    const hierarchy = buildGoalHierarchy([], [documentSubgoal]);

    expect(hierarchy.elementsById.get(30)).toBe(documentSubgoal);
    expect(hierarchy.elementsById.get(31)).toBe(nested);
    expect(standardizedSubgoals(hierarchy).map((node) => node.key)).toEqual([
      "element:30",
      "element:31",
    ]);
    expect(directGoalLikeChildrenForElement(hierarchy, documentSubgoal)).toEqual([
      { kind: "element", key: "element:31", element: nested },
    ]);
  });

  it("keeps element and Goal identities distinct when numeric IDs overlap", () => {
    const subgoal: StrategicPlanElement = {
      id: 2,
      document_id: 1,
      element_type: "subgoal",
      title: "Element subgoal",
    };
    const attached = goal(2, { parent_plan_element_id: 999 });
    const hierarchy = buildGoalHierarchy([attached], [subgoal, subgoal]);

    expect(standardizedSubgoals(hierarchy).map((node) => node.key)).toEqual([
      "element:2",
      "goal:2",
    ]);
  });
});
