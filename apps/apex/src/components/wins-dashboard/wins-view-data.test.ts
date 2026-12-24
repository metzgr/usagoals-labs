import { describe, expect, it } from "vitest";

import type { Goal, PressReleaseWinItem } from "@/api/client";

import {
  buildWinsPriorityOptions,
  deriveVisibleWins,
  summarizeVisibleWins,
} from "./wins-view-data";

function win(
  id: number,
  objectiveId: number,
  pressReleaseId: number,
  title: string,
  overrides: Partial<PressReleaseWinItem> = {}
): PressReleaseWinItem {
  return {
    id,
    press_release_id: pressReleaseId,
    press_release_title: `Release ${pressReleaseId}`,
    press_release_url: `https://example.test/releases/${pressReleaseId}`,
    objective_id: objectiveId,
    objective_title: `Objective ${objectiveId}`,
    goal_id: 1,
    goal_title: "Goal 1",
    win_title: title,
    evidence_snippets: [],
    geographies: [],
    populations: [],
    key_stats: [],
    organization_mentions: [],
    ...overrides,
  };
}

describe("wins view derivation", () => {
  it("builds goal, objective, and subgoal filters in strategy-tree order", () => {
    const goals = [
      {
        id: 20,
        number: "2",
        title: "Second goal",
        sequence: 2,
        objectives: [
          {
            id: 202,
            goal_id: 20,
            number: "2.2",
            title: "Second objective",
            measures: [],
          },
          {
            id: 201,
            goal_id: 20,
            number: "2.1",
            title: "First objective",
            measures: [],
          },
        ],
        plan_elements: [
          {
            id: 2002,
            document_id: 1,
            objective_id: 202,
            element_type: "sub_objective",
            number: "2.2.a",
            title: "Later branch",
            sequence: 1,
          },
          {
            id: 2001,
            document_id: 1,
            objective_id: 201,
            element_type: "sub_objective",
            number: "2.1.a",
            title: "Earlier branch",
            sequence: 1,
          },
        ],
      },
      {
        id: 10,
        number: "1",
        title: "First goal",
        sequence: 1,
        objectives: [
          {
            id: 101,
            goal_id: 10,
            number: "1.1",
            title: "Opening objective",
            measures: [],
            plan_elements: [
              {
                id: 1002,
                document_id: 1,
                objective_id: 101,
                element_type: "sub_objective",
                number: "1.1.b",
                title: "Second subgoal",
                sequence: 2,
              },
              {
                id: 1001,
                document_id: 1,
                objective_id: 101,
                element_type: "sub_objective",
                number: "1.1.a",
                title: "First subgoal",
                sequence: 1,
              },
            ],
          },
        ],
        plan_elements: [
          {
            id: 1002,
            document_id: 1,
            objective_id: 101,
            element_type: "sub_objective",
            number: "1.1.b",
            title: "Second subgoal",
            sequence: 2,
          },
          {
            id: 1001,
            document_id: 1,
            objective_id: 101,
            element_type: "sub_objective",
            number: "1.1.a",
            title: "First subgoal",
            sequence: 1,
          },
        ],
      },
    ] as Goal[];
    const wins = [
      win(1, 202, 100, "Later win", {
        goal_id: 20,
        strategic_plan_element_id: 2002,
        element_title: "Later branch",
      }),
      win(2, 101, 101, "Opening win", {
        goal_id: 10,
        strategic_plan_element_id: 1002,
        element_title: "Second subgoal",
      }),
      win(3, 201, 102, "Earlier win", {
        goal_id: 20,
        strategic_plan_element_id: 2001,
        element_title: "Earlier branch",
      }),
      win(4, 101, 103, "First subgoal win", {
        goal_id: 10,
        strategic_plan_element_id: 1001,
        element_title: "First subgoal",
      }),
    ];

    expect(buildWinsPriorityOptions(goals, wins).map((option) => option.key)).toEqual([
      "goal-10",
      "goal-20",
      "objective-101",
      "objective-201",
      "objective-202",
      "element-1001",
      "element-1002",
      "element-2001",
      "element-2002",
    ]);
    expect(buildWinsPriorityOptions(goals, wins).map((option) => option.group)).toEqual([
      "Goals",
      "Goals",
      "Objectives",
      "Objectives",
      "Objectives",
      "Subgoal",
      "Subgoal",
      "Subgoal",
      "Subgoal",
    ]);
  });

  it("filters before deduplication and keeps the matching row's provenance", () => {
    const otherGeography = win(1, 10, 100, "Strengthened a coalition", {
      confidence: "high",
      geographies: [{ id: 1, geography: "European Union" }],
    });
    const hormuz = win(2, 10, 200, "Strengthened a coalition", {
      confidence: "low",
      geographies: [{ id: 2, geography: "Strait of Hormuz" }],
    });

    const visible = deriveVisibleWins([otherGeography, hormuz], {
      element: null,
      geography: "Strait of Hormuz",
      population: null,
    });

    expect(visible).toHaveLength(1);
    expect(visible[0]).toBe(hormuz);
    expect(visible[0].press_release_id).toBe(200);
  });

  it("derives every headline metric from the filtered, deduplicated wins", () => {
    const visible = [
      win(1, 10, 100, "Win one"),
      win(2, 10, 100, "Win two"),
      win(3, 20, 200, "Win three"),
      win(4, 20, 100, "Win one"),
    ];

    expect(summarizeVisibleWins(visible, 8)).toEqual({
      wins: 3,
      pressReleases: 2,
      coveredObjectives: 2,
      coveragePercent: 25,
    });
  });

  it("returns no percentage when a plan has no objective denominator", () => {
    expect(summarizeVisibleWins([], 0)).toEqual({
      wins: 0,
      pressReleases: 0,
      coveredObjectives: 0,
      coveragePercent: null,
    });
  });
});
