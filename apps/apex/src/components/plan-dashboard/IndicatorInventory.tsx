import { BarChart3, CircleCheck } from "lucide-react";

import type { Goal } from "@/api/client";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import {
  MeasureNameButton,
  SectionHeader,
  ShowAll,
  GoalHeading,
  groupByGoal,
  type SelectMeasure,
} from "./shared";

// Named indicators the plan declares without values yet (Treasury-style
// shells). They are listed — visible, searchable, clickable — rather than
// only counted, so a coordinator can still scan what the plan intends to
// measure. Icons mirror the Narrative's metric/milestone iconography.
export function IndicatorInventory({
  entries,
  onSelect,
  onGoToGoalNarrative,
}: {
  entries: NormalizedMeasure[];
  onSelect: SelectMeasure;
  onGoToGoalNarrative?: (goal: Goal) => void;
}) {
  if (entries.length === 0) return null;
  const groups = groupByGoal(entries);

  return (
    <section aria-label="Declared indicators" className="flex flex-col gap-4">
      <SectionHeader
        title="Declared indicators"
        subtitle={`${entries.length} named without published values yet`}
      />
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.goal?.id ?? "plan"} className="flex min-w-0 flex-col gap-2">
            <GoalHeading goal={group.goal} />
            <ShowAll items={group.entries} limit={12}>
              {(visible) => (
                <ul className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((entry) => {
                    const Icon = entry.kind === "metric" ? BarChart3 : CircleCheck;
                    return (
                      <li
                        key={entry.measure.id}
                        className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2"
                      >
                        <Icon
                          className="mt-[5px] h-3.5 w-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <MeasureNameButton
                          entry={entry}
                          onSelect={onSelect}
                          className="text-sm leading-6 text-foreground"
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShowAll>
          </div>
        ))}
      </div>
    </section>
  );
}
