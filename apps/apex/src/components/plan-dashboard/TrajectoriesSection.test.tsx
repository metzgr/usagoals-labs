import { describe, expect, it } from "vitest";

import type { Goal, Measure, Objective, StrategicPlanElement } from "@/api/client";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import {
  elementGroupKey,
  elementGroupMeta,
  measureFolderOrderKey,
} from "./TrajectoriesSection";

const measure = { id: 1, name: "Fatal overdose rate" } as Measure;

function entry(overrides: Partial<NormalizedMeasure>): NormalizedMeasure {
  return {
    measure,
    points: [],
    numericPoints: [],
    current: null,
    baseline: null,
    target: null,
    direction: "unknown",
    progress: null,
    ...overrides,
  } as NormalizedMeasure;
}

describe("measure folder titles", () => {
  it("includes the direct parent's strategy-tree number", () => {
    const element = {
      id: 3,
      number: "1.2.3",
      title: "Save American lives by reducing fatal overdoses",
      element_type: "sub_objective",
    } as StrategicPlanElement;

    expect(elementGroupMeta(entry({ element }))).toMatchObject({
      number: "1.2.3",
      title: "Save American lives by reducing fatal overdoses",
    });
  });

  it("uses objective and goal numbers when they directly own the measures", () => {
    const objective = { id: 2, number: "2.1", title: "Expand prevention" } as Objective;
    const goal = { id: 1, number: "Goal 2", title: "Reduce overdoses" } as Goal;

    expect(elementGroupMeta(entry({ objective }))).toMatchObject({
      number: "2.1",
      title: "Expand prevention",
    });
    expect(elementGroupMeta(entry({ goal }))).toMatchObject({
      number: "2",
      title: "Reduce overdoses",
    });
  });

  it("uses a display sequence when that is the strategy tree's ordinal", () => {
    const element = {
      id: 4,
      sequence: 3,
      title: "Improve treatment access",
      element_type: "sub_objective",
    } as StrategicPlanElement;

    expect(elementGroupMeta(entry({ element }))).toMatchObject({
      number: "3",
      title: "Improve treatment access",
    });
  });

  it("rolls an objective-owned subgoal into its objective folder", () => {
    const objective = { id: 2, number: "1.1", title: "Build workforce skills" } as Objective;
    const element = {
      id: 5,
      number: "1",
      title: "Prepare Americans for high-paying skilled trade jobs",
      element_type: "subgoal",
    } as StrategicPlanElement;

    expect(elementGroupMeta(entry({ objective, element }))).toMatchObject({
      number: "1.1",
      title: "Build workforce skills",
    });
    expect(elementGroupKey(entry({ objective, element }))).toBe("objective-2");
  });

  it("groups sibling subgoals with indicators into one objective folder", () => {
    const objective = { id: 7, number: "1.1", title: "Build workforce skills" } as Objective;
    const first = entry({
      objective,
      element: { id: 10, number: "1", element_type: "subgoal" } as StrategicPlanElement,
    });
    const second = entry({
      objective,
      element: { id: 11, number: "2", element_type: "subgoal" } as StrategicPlanElement,
    });

    expect(elementGroupKey(first)).toBe("objective-7");
    expect(elementGroupKey(second)).toBe("objective-7");
  });

  it("does not invent a number for plan-wide measures", () => {
    expect(elementGroupMeta(entry({}))).toMatchObject({
      number: "",
      title: "Plan-wide",
    });
  });

  it("orders folders by hierarchy instead of measure data richness", () => {
    const goal = { id: 1, number: "2", title: "Protecting American workers" } as Goal;
    const folders = ["2.4", "2.1", "2.3", "2.2"].map((number, index) =>
      entry({
        goal,
        objective: { id: index + 1, number, title: `Objective ${number}` } as Objective,
        element: {
          id: index + 10,
          number: "1",
          title: `Performance goal ${number}`,
          element_type: "subgoal",
        } as StrategicPlanElement,
      })
    );

    expect(
      folders
        .sort((left, right) =>
          measureFolderOrderKey(left).localeCompare(measureFolderOrderKey(right), undefined, {
            numeric: true,
          })
        )
        .map((folder) => measureFolderOrderKey(folder))
    ).toEqual(["2.1", "2.2", "2.3", "2.4"]);
  });
});
