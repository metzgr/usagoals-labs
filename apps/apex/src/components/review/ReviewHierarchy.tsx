import { useMemo, useState } from "react";

import type { Goal, Measure, Objective, StakeholderMention, StrategicPlanElement } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import {
  attachedGoalsForElement,
  attachedGoalsForGoal,
  attachedGoalsForObjective,
  buildGoalHierarchy,
  descendantGoalsForGoal,
  type GoalHierarchy,
} from "@/lib/goal-hierarchy";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type ReviewSelection = {
  title: string;
  sourcePage?: number;
  description?: string;
  highlightText?: string;
};

type GroupedAgencyMention = {
  label: string;
  role?: string;
  mentions: StakeholderMention[];
};

function cleanGoalNumber(number?: string) {
  if (!number) return "";
  return number.replace(/^goal\s*/i, "").trim();
}

function collectAgencyMentions(goal: Goal) {
  const mentions = [
    ...(goal.agency_mentions || []),
    ...goal.objectives.flatMap((objective) => objective.agency_mentions || []),
  ];
  const filteredMentions = mentions.filter(
    (mention) => mention.mention_role && mention.mention_role !== "referenced"
  );
  const sortedMentions = [...filteredMentions].sort((a, b) => {
    const pageA = a.source_page ?? Number.MAX_SAFE_INTEGER;
    const pageB = b.source_page ?? Number.MAX_SAFE_INTEGER;
    if (pageA !== pageB) return pageA - pageB;
    return (a.agency_abbreviation || a.agency_name || a.mention_text).localeCompare(
      b.agency_abbreviation || b.agency_name || b.mention_text
    );
  });

  const grouped = new Map<string, GroupedAgencyMention>();

  for (const mention of sortedMentions) {
    const label = mention.agency_abbreviation || mention.agency_name || mention.mention_text;
    if (!label) continue;
    const key = label.toLowerCase();
    const existing = grouped.get(key);
    if (existing) {
      const mentionKey = `${mention.source_page || ""}::${(
        mention.evidence_text ||
        mention.relationship_summary ||
        mention.mention_text
      ).trim().toLowerCase()}`;
      const alreadyIncluded = existing.mentions.some((candidate) => {
        const candidateKey = `${candidate.source_page || ""}::${(
          candidate.evidence_text ||
          candidate.relationship_summary ||
          candidate.mention_text
        ).trim().toLowerCase()}`;
        return candidateKey === mentionKey;
      });
      if (!alreadyIncluded) {
        existing.mentions.push(mention);
      }
      continue;
    }
    grouped.set(key, {
      label,
      role: mention.mention_role,
      mentions: [mention],
    });
  }

  return Array.from(grouped.values());
}

function selectGoalSourcePage(goal: Goal) {
  const candidatePages = [
    goal.source_page,
    ...goal.objectives.map((objective) => objective.source_page),
  ].filter((page): page is number => typeof page === "number");

  if (candidatePages.length === 0) return undefined;
  return Math.min(...candidatePages);
}

function selectFromGoal(goal: Goal): ReviewSelection {
  return {
    title: goal.source_text || goal.title,
    sourcePage: selectGoalSourcePage(goal),
    description: goal.subtitle || goal.description,
    highlightText: goal.source_highlight_text || goal.source_text || goal.title,
  };
}

function selectFromObjective(objective: Objective): ReviewSelection {
  return {
    title: objective.source_text || objective.title,
    sourcePage: objective.source_page,
    description: objective.description,
    highlightText: objective.source_highlight_text || objective.source_text || objective.title,
  };
}

function selectFromPlanElement(element: StrategicPlanElement): ReviewSelection {
  return {
    title: element.source_text || element.text_value || element.title || element.agency_label || "Plan element",
    sourcePage: element.source_page,
    description: element.description || element.text_value,
    highlightText: element.source_highlight_text || element.source_text || element.text_value || element.title,
  };
}

function selectFromMeasure(measure: Measure): ReviewSelection {
  return {
    title: measure.source_text || measure.name,
    sourcePage: measure.source_page,
    description: measure.agency_label || measure.indicator_type,
    highlightText: measure.source_highlight_text || measure.source_text || measure.name,
  };
}

function planElementLabel(element: StrategicPlanElement) {
  const label = element.agency_label || element.element_type.replace(/_/g, " ");
  return element.number ? `${label} ${element.number}` : label;
}

function objectiveElementMeasureGroups(objective: Objective, hierarchy: GoalHierarchy) {
  return (objective.plan_elements || [])
    .filter(
      (element) =>
        (element.measures?.length ?? 0) > 0 ||
        attachedGoalsForElement(hierarchy, element.id).length > 0
    )
    .map((element) => ({
      element,
      measures: element.measures || [],
    }));
}

function attachedGoalMeasureCount(hierarchy: GoalHierarchy, goals: Goal[]) {
  return new Set(
    goals.flatMap((goal) =>
      descendantGoalsForGoal(hierarchy, goal).flatMap((candidate) =>
        (candidate.measures || []).map((measure) => measure.id)
      )
    )
  ).size;
}

function objectiveMeasureCount(objective: Objective, hierarchy: GoalHierarchy) {
  return (
    (objective.measures?.length ?? 0) +
    objectiveElementMeasureGroups(objective, hierarchy).reduce(
      (total, group) =>
        total +
        group.measures.length +
        attachedGoalMeasureCount(hierarchy, attachedGoalsForElement(hierarchy, group.element.id)),
      0
    ) +
    attachedGoalMeasureCount(hierarchy, attachedGoalsForObjective(hierarchy, objective.id))
  );
}

function formatObjectiveNumber(
  goal: Goal,
  objective: Objective,
  index: number,
  inlineNumbering: boolean
) {
  if (!inlineNumbering) {
    return objective.number || "Objective";
  }

  const goalNumber = cleanGoalNumber(goal.number);
  const normalizedObjectiveNumber = (objective.number || String(index + 1)).trim();

  if (normalizedObjectiveNumber) {
    const objectiveSegments = normalizedObjectiveNumber.match(/\d+/g);
    if (objectiveSegments && objectiveSegments.length > 1) {
      return objectiveSegments.join(".");
    }
    if (goalNumber && objectiveSegments?.[0]) {
      return `${goalNumber}.${objectiveSegments[0]}`;
    }
    return normalizedObjectiveNumber;
  }

  return String(index + 1);
}

function formatMentionRole(role?: string) {
  if (role) return "Collaborator";
  return "Agency mention";
}

function groupGoalsByCategory(goals: Goal[]) {
  const groups: Array<{ key: string; category?: string; goals: Goal[] }> = [];

  for (const goal of goals) {
    const category = goal.goal_category?.trim();
    const categoryKey = category ? `category:${category.toLowerCase()}` : undefined;
    const previous = groups[groups.length - 1];

    if (category && previous?.key.startsWith(`${categoryKey}:`)) {
      previous.goals.push(goal);
      continue;
    }

    groups.push({
      key: categoryKey ? `${categoryKey}:${groups.length}` : `goal:${goal.id}`,
      category,
      goals: [goal],
    });
  }

  return groups;
}

function ObjectiveList({
  goal,
  hierarchy,
  onSelect,
  inlineObjectiveNumbering,
}: {
  goal: Goal;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ReviewSelection) => void;
  inlineObjectiveNumbering: boolean;
}) {
  if (goal.objectives.length === 0) return null;
  const hasAnyLowerContent = goal.objectives.some(
    (objective) =>
      objectiveMeasureCount(objective, hierarchy) > 0 ||
      attachedGoalsForObjective(hierarchy, objective.id).length > 0 ||
      objectiveElementMeasureGroups(objective, hierarchy).length > 0
  );

  return (
    <div className="overflow-hidden rounded-lg border bg-background/60">
      {goal.objectives.map((objective, index) => {
        const elementMeasureGroups = objectiveElementMeasureGroups(objective, hierarchy);
        const attachedGoals = attachedGoalsForObjective(hierarchy, objective.id);
        const directMeasures = objective.measures || [];
        const measureCount = objectiveMeasureCount(objective, hierarchy);
        const hasLowerContent =
          measureCount > 0 || elementMeasureGroups.length > 0 || attachedGoals.length > 0;

        return (
          <div key={objective.id} className={index > 0 ? "border-t border-taupe-200" : ""}>
            <button
              className={`flex w-full items-start justify-between gap-3 px-3 text-left hover:bg-muted ${
                hasAnyLowerContent ? "pb-1 pt-3" : "pb-2 pt-2"
              }`}
              onClick={() => onSelect(selectFromObjective(objective))}
            >
              <div className="min-w-0 flex items-start gap-3">
                <div className="min-w-0">
                  {inlineObjectiveNumbering ? (
                    <div className="flex items-start gap-3 sm:items-center">
                      <div className="min-w-5 text-xs font-medium text-muted-foreground">
                        {formatObjectiveNumber(goal, objective, goal.objectives.indexOf(objective), true)}
                      </div>
                      <div className="min-w-0 text-sm text-foreground">{objective.title}</div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs font-medium text-muted-foreground">
                        {formatObjectiveNumber(goal, objective, goal.objectives.indexOf(objective), false)}
                      </div>
                      <div className="text-sm text-foreground">{objective.title}</div>
                    </>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-start gap-2 self-start sm:items-center sm:self-center">
                {measureCount > 0 ? (
                  <Badge variant="outline" className="shrink-0 whitespace-nowrap bg-white text-[11px] leading-none">
                    {measureCount} measures
                  </Badge>
                ) : null}
                {objective.source_page ? (
                  <Badge
                    variant="secondary"
                    className="shrink-0 whitespace-nowrap bg-muted leading-none hover:bg-muted"
                  >
                    p. {objective.source_page}
                  </Badge>
                ) : null}
              </div>
            </button>
            {hasLowerContent ? (
              <div className="bg-muted/20 px-3 pb-3 pt-1">
                <div className="ml-8 flex flex-col gap-3">
                  {directMeasures.length > 0 ? (
                    <ul className="flex flex-col gap-1">
                      {directMeasures.map((measure) => (
                        <li key={measure.id}>
                          <button
                            className="text-left text-[12px] font-normal leading-4 text-muted-foreground hover:text-foreground"
                            type="button"
                            onClick={() => onSelect(selectFromMeasure(measure))}
                          >
                            {measure.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {elementMeasureGroups.map(({ element, measures }) => (
                    <div key={element.id} className="rounded-md border bg-background/80 p-2">
                      <button
                        className="flex w-full items-start justify-between gap-3 text-left"
                        type="button"
                        onClick={() => onSelect(selectFromPlanElement(element))}
                      >
                        <div className="min-w-0">
                          <div className="font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                            {planElementLabel(element)}
                          </div>
                          <div className="mt-1 text-xs leading-4 text-foreground">
                            {element.title || element.description || element.text_value}
                          </div>
                        </div>
                        {element.source_page ? (
                          <Badge variant="secondary" className="shrink-0 whitespace-nowrap bg-muted leading-none">
                            p. {element.source_page}
                          </Badge>
                        ) : null}
                      </button>
                      {measures.length > 0 ? (
                        <ul className="mt-2 flex flex-col gap-1 border-t pt-2">
                          {measures.map((measure) => (
                            <li key={measure.id}>
                              <button
                                className="text-left text-[12px] font-normal leading-4 text-muted-foreground hover:text-foreground"
                                type="button"
                                onClick={() => onSelect(selectFromMeasure(measure))}
                              >
                                {measure.name}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <AttachedGoalRows
                        goals={attachedGoalsForElement(hierarchy, element.id)}
                        hierarchy={hierarchy}
                        onSelect={onSelect}
                      />
                    </div>
                  ))}
                  <AttachedGoalRows
                    goals={attachedGoals}
                    hierarchy={hierarchy}
                    onSelect={onSelect}
                  />
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function AttachedGoalRows({
  goals,
  hierarchy,
  onSelect,
}: {
  goals: Goal[];
  hierarchy: GoalHierarchy;
  onSelect: (selection: ReviewSelection) => void;
}) {
  if (goals.length === 0) return null;

  return (
    <div className="mt-3 space-y-2 border-t pt-3" data-attached-goals>
      {goals.map((goal) => {
        const measures = goal.measures || [];
        const childGoals = attachedGoalsForGoal(hierarchy, goal.id);
        return (
          <div key={goal.id}>
            <button
              type="button"
              className="block w-full text-left"
              onClick={() => onSelect(selectFromGoal(goal))}
            >
              <div className="text-[11px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                {goal.alias || (goal.number ? `Goal ${cleanGoalNumber(goal.number)}` : "Goal")}
              </div>
              <div className="mt-1 text-xs font-medium leading-4 text-foreground">
                {goal.title}
              </div>
            </button>
            {measures.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1">
                {measures.map((measure) => (
                  <li key={measure.id}>
                    <button
                      type="button"
                      className="text-left text-[12px] leading-4 text-muted-foreground hover:text-foreground"
                      onClick={() => onSelect(selectFromMeasure(measure))}
                    >
                      {measure.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <AttachedGoalRows goals={childGoals} hierarchy={hierarchy} onSelect={onSelect} />
          </div>
        );
      })}
    </div>
  );
}

function GoalReferenceFooter({ goal }: { goal: Goal }) {
  const footerMentions = useMemo(() => collectAgencyMentions(goal), [goal]);
  const [selectedMention, setSelectedMention] = useState<GroupedAgencyMention | null>(null);

  if (footerMentions.length === 0) return null;

  return (
    <>
      <div className={goal.objectives.length > 0 ? "pt-3" : "pt-1"}>
        <div className="flex flex-wrap gap-2">
          {footerMentions.map((mention) => {
            return (
              <button
                key={`${goal.id}-footer-mention-${mention.label}`}
                type="button"
                onClick={() => setSelectedMention(mention)}
              >
                <Badge
                  variant="outline"
                  className="rounded-full bg-taupe-50 text-[11px] transition-colors hover:bg-muted"
                >
                  {mention.label}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>

      <Dialog open={!!selectedMention} onOpenChange={(open) => !open && setSelectedMention(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {selectedMention?.label || "Agency mention"}
            </DialogTitle>
            <DialogDescription>
              {formatMentionRole(selectedMention?.role)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {selectedMention?.mentions.map((mention, index) => (
              <div key={mention.id}>
                {index > 0 ? <div className="mb-3" /> : null}
                <div className="rounded-md bg-muted p-4 italic text-foreground">
                  {mention.evidence_text || mention.relationship_summary}
                  {mention.source_page ? (
                    <div className="mt-2 not-italic text-xs font-medium text-muted-foreground">
                      Found on page {mention.source_page}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function GoalCard({
  goal,
  hierarchy,
  onSelect,
  inlineObjectiveNumbering,
  embedded = false,
}: {
  goal: Goal;
  hierarchy: GoalHierarchy;
  onSelect: (selection: ReviewSelection) => void;
  inlineObjectiveNumbering: boolean;
  embedded?: boolean;
}) {
  const hasLowerSection =
    goal.objectives.length > 0 ||
    attachedGoalsForGoal(hierarchy, goal.id).length > 0 ||
    collectAgencyMentions(goal).length > 0;

  return (
    <div className={embedded ? "overflow-hidden bg-transparent" : "overflow-hidden rounded-xl border bg-card/80"}>
      <div className="p-2">
        <button
          className="w-full rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/60"
          onClick={() => onSelect(selectFromGoal(goal))}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                {goal.number ? `Goal ${cleanGoalNumber(goal.number)}` : "Goal"}
              </div>
              <div className="mt-3 text-sm font-semibold text-foreground">{goal.title}</div>
            </div>
            {goal.source_page ? (
              <Badge variant="outline" className="shrink-0 whitespace-nowrap leading-none">
                p. {goal.source_page}
              </Badge>
            ) : null}
          </div>
        </button>
      </div>

      {hasLowerSection ? (
        <div className="px-5 pb-5">
          <ObjectiveList
            goal={goal}
            hierarchy={hierarchy}
            onSelect={onSelect}
            inlineObjectiveNumbering={inlineObjectiveNumbering}
          />
          <AttachedGoalRows
            goals={attachedGoalsForGoal(hierarchy, goal.id)}
            hierarchy={hierarchy}
            onSelect={onSelect}
          />
          <GoalReferenceFooter goal={goal} />
        </div>
      ) : null}
    </div>
  );
}

export function ReviewHierarchy({
  goals,
  onSelect,
  inlineObjectiveNumbering = false,
}: {
  goals: Goal[];
  onSelect: (selection: ReviewSelection) => void;
  inlineObjectiveNumbering?: boolean;
}) {
  const hierarchy = useMemo(() => buildGoalHierarchy(goals), [goals]);
  const rootGoals = hierarchy.rootGoals;
  if (goals.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
        No hierarchy available.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupGoalsByCategory(rootGoals).map((group) => {
        if (!group.category) {
          const [goal] = group.goals;
          return (
            <GoalCard
              key={goal.id}
              goal={goal}
              hierarchy={hierarchy}
              onSelect={onSelect}
              inlineObjectiveNumbering={inlineObjectiveNumbering}
            />
          );
        }

        return (
          <div key={group.key} className="overflow-hidden rounded-xl border bg-card/80">
            <div className="px-5 pt-5">
              <Badge variant="secondary" className="rounded-full text-xs font-cond font-semibold uppercase tracking-[0.02em]">
                {group.category}
              </Badge>
            </div>
            <div className="px-5 pb-5 pt-3">
              <div className="overflow-hidden rounded-lg border bg-background/60">
                <div className="divide-y divide-taupe-200">
                  {group.goals.map((goal) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      hierarchy={hierarchy}
                      onSelect={onSelect}
                      inlineObjectiveNumbering={inlineObjectiveNumbering}
                      embedded
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
