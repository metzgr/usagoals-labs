import type {
  Goal,
  PressReleaseWinItem,
  StrategicPlanElement,
} from "@/api/client";
import type { FilterComboOption } from "@/components/plan-dashboard/FilterCombobox";

import { canonicalizeGeography } from "./mentions-data";
import {
  dedupeWinsForConsolidatedList,
  dedupeWinsWithinObjectives,
} from "./wins-deduplication";

export interface WinsViewCriteria {
  query?: string;
  element: string | null;
  geography: string | null;
  population: string | null;
}

export interface WinsViewSummary {
  wins: number;
  pressReleases: number;
  coveredObjectives: number;
  coveragePercent: number | null;
}

function strategyOrder(
  left: { id: number; sequence?: number; number?: string; title?: string },
  right: { id: number; sequence?: number; number?: string; title?: string }
): number {
  const sequenceDifference =
    (left.sequence ?? Number.MAX_SAFE_INTEGER) -
    (right.sequence ?? Number.MAX_SAFE_INTEGER);
  if (sequenceDifference !== 0) return sequenceDifference;
  const labelDifference = [left.number, left.title]
    .filter(Boolean)
    .join(" ")
    .localeCompare([right.number, right.title].filter(Boolean).join(" "), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  return labelDifference || left.id - right.id;
}

function orderedElements(elements: StrategicPlanElement[]): StrategicPlanElement[] {
  return [...elements]
    .sort(strategyOrder)
    .flatMap((element) => [element, ...orderedElements(element.children ?? [])]);
}

/** Build priority options in corpus hierarchy order, retaining only rows with wins. */
export function buildWinsPriorityOptions(
  goals: Goal[],
  wins: PressReleaseWinItem[]
): FilterComboOption[] {
  const winningGoalIds = new Set(wins.map((win) => win.goal_id));
  const winningObjectiveIds = new Set(wins.map((win) => win.objective_id));
  const winningElementIds = new Set(
    wins
      .map((win) => win.strategic_plan_element_id)
      .filter((id): id is number => id != null)
  );
  const goalOptions: FilterComboOption[] = [];
  const objectiveOptions: FilterComboOption[] = [];
  const elementOptions: FilterComboOption[] = [];
  const seenGoals = new Set<number>();
  const seenObjectives = new Set<number>();
  const seenElements = new Set<number>();

  for (const goal of [...goals].sort(strategyOrder)) {
    if (winningGoalIds.has(goal.id)) {
      seenGoals.add(goal.id);
      goalOptions.push({
        key: `goal-${goal.id}`,
        group: "Goals",
        label: [goal.number, goal.title].filter(Boolean).join(" "),
      });
    }

    const mirroredGoalElements = goal.plan_elements ?? [];
    const goalElements = orderedElements(
      mirroredGoalElements.filter((element) => !element.objective_id)
    );
    for (const objective of [...(goal.objectives ?? [])].sort(strategyOrder)) {
      if (winningObjectiveIds.has(objective.id)) {
        seenObjectives.add(objective.id);
        objectiveOptions.push({
          key: `objective-${objective.id}`,
          group: "Objectives",
          label: [objective.number, objective.title].filter(Boolean).join(" "),
        });
      }
      const objectiveElements = [
        ...(objective.plan_elements ?? []),
        ...mirroredGoalElements.filter(
          (element) => element.objective_id === objective.id
        ),
      ];
      goalElements.push(...orderedElements(objectiveElements));
    }

    for (const element of goalElements) {
      if (!winningElementIds.has(element.id) || seenElements.has(element.id)) continue;
      seenElements.add(element.id);
      elementOptions.push({
        key: `element-${element.id}`,
        group: "Subgoal",
        label: [element.number, element.title || element.agency_label]
          .filter(Boolean)
          .join(" "),
      });
    }
  }

  // Preserve accepted win rows even if a partial profile omitted their owner.
  for (const win of wins) {
    if (!seenGoals.has(win.goal_id)) {
      seenGoals.add(win.goal_id);
      goalOptions.push({
        key: `goal-${win.goal_id}`,
        group: "Goals",
        label: [win.goal_number, win.goal_title].filter(Boolean).join(" "),
      });
    }
    if (!seenObjectives.has(win.objective_id)) {
      seenObjectives.add(win.objective_id);
      objectiveOptions.push({
        key: `objective-${win.objective_id}`,
        group: "Objectives",
        label: [win.objective_number, win.objective_title].filter(Boolean).join(" "),
      });
    }
    if (
      win.strategic_plan_element_id != null &&
      win.element_title &&
      !seenElements.has(win.strategic_plan_element_id)
    ) {
      seenElements.add(win.strategic_plan_element_id);
      elementOptions.push({
        key: `element-${win.strategic_plan_element_id}`,
        group: "Subgoal",
        label: [win.element_number, win.element_title].filter(Boolean).join(" "),
      });
    }
  }

  return [...goalOptions, ...objectiveOptions, ...elementOptions];
}

/**
 * Apply the toolbar criteria to raw alignment rows before collapsing repeated
 * objective/title alignments. Filtering first preserves the provenance of the
 * matching row instead of substituting a representative that may not carry
 * the selected geography, population, or plan element.
 */
export function filterWinsForView(
  wins: PressReleaseWinItem[],
  criteria: WinsViewCriteria
): PressReleaseWinItem[] {
  const normalizedQuery = criteria.query?.trim().toLowerCase() ?? "";

  return wins.filter((win) => {
    if (normalizedQuery) {
      const haystack = [
        win.win_title,
        win.win_description,
        win.press_release_title,
        win.goal_title,
        win.objective_title,
        win.element_title,
        ...(win.geographies ?? []).map((item) => item.geography),
        ...(win.populations ?? []).map((item) => item.population),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    if (criteria.element) {
      const matchesElement =
        criteria.element === `goal-${win.goal_id}` ||
        criteria.element === `objective-${win.objective_id}` ||
        (win.strategic_plan_element_id &&
          criteria.element === `element-${win.strategic_plan_element_id}`);
      if (!matchesElement) return false;
    }

    if (criteria.geography) {
      const hasGeography = (win.geographies ?? []).some(
        (item) =>
          canonicalizeGeography(item.geography) === criteria.geography
      );
      if (!hasGeography) return false;
    }

    if (criteria.population) {
      const hasPopulation = (win.populations ?? []).some(
        (item) => item.population.trim() === criteria.population
      );
      if (!hasPopulation) return false;
    }

    return true;
  });
}

/** The rows users can see: filter first, then deduplicate within objectives. */
export function deriveVisibleWins(
  wins: PressReleaseWinItem[],
  criteria: WinsViewCriteria
): PressReleaseWinItem[] {
  return dedupeWinsWithinObjectives(filterWinsForView(wins, criteria));
}

/** Every headline number is derived from the same visible win slice. */
export function summarizeVisibleWins(
  wins: PressReleaseWinItem[],
  objectiveTotal: number
): WinsViewSummary {
  const uniqueWins = dedupeWinsForConsolidatedList(wins);
  const pressReleases = new Set(
    uniqueWins.map((win) => win.press_release_id)
  ).size;
  const coveredObjectives = new Set(wins.map((win) => win.objective_id)).size;
  const coveragePercent =
    objectiveTotal > 0
      ? Math.round((coveredObjectives / objectiveTotal) * 100)
      : null;

  return {
    wins: uniqueWins.length,
    pressReleases,
    coveredObjectives,
    coveragePercent,
  };
}
