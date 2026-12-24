import { describe, expect, it } from "vitest";

import type { Document, Goal } from "@/api/client";
import {
  collectAllMeasures,
  countRootGoals,
  groupGoalsByDocument,
} from "./agency-goal-groups";

function fixture(): { goals: Goal[]; documents: Document[] } {
  const root: Goal = {
    id: 1,
    document_id: 10,
    number: "1",
    title: "Improve service",
    objectives: [
      {
        id: 2,
        goal_id: 1,
        number: "1.1",
        title: "Resolve requests quickly",
        measures: [],
        plan_elements: [
          {
            id: 3,
            document_id: 10,
            objective_id: 2,
            element_type: "subgoal",
            agency_label: "Performance Goal",
            title: "Shorter processing time",
            measures: [],
          },
        ],
      },
    ],
  };
  const attached: Goal = {
    id: 4,
    document_id: 10,
    number: "1.1.1",
    title: "Meet the service window",
    alias: "Priority Result",
    parent_plan_element_id: 3,
    measures: [{ id: 5, goal_id: 4, name: "Requests completed on time" }],
    objectives: [],
  };
  const document: Document = {
    id: 10,
    title: "Service plan",
    agency_name: "Example Agency",
    agency_abbreviation: "EA",
    document_type: "strategic_plan",
    fiscal_year: 2026,
    status: "extracted",
    file_path: "documents/service-plan.pdf",
  };
  return { goals: [root, attached], documents: [document] };
}

describe("AgencyProfile goal grouping", () => {
  it("keeps the all-goal document count while deriving only true roots for display", () => {
    const { goals, documents } = fixture();
    const [group] = groupGoalsByDocument(goals, documents);

    expect(group.goals).toHaveLength(2);
    expect(group.rootGoalCount).toBe(1);
    expect(countRootGoals(group.goals)).toBe(1);
    expect(group.hierarchy.rootGoals.map((goal) => goal.id)).toEqual([1]);
    expect(group.hierarchy.attachedByElementId.get(3)?.map((goal) => goal.id)).toEqual([4]);
  });

  it("includes measures owned directly by attached goals", () => {
    const { goals } = fixture();
    expect(collectAllMeasures(goals).map((measure) => measure.name)).toEqual([
      "Requests completed on time",
    ]);
  });
});
