import { Circle } from "lucide-react";

import type { Goal } from "@/api/client";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import { Badge } from "@/components/ui/badge";
import {
  MeasureNameButton,
  SectionHeader,
  ShowAll,
  GoalHeading,
  groupByGoal,
  type SelectMeasure,
} from "./shared";

// A milestone's "target" is qualitative state text ("Operational", "Phase 3")
// or absent entirely (a declared milestone with no captured detail). Show the
// plan's own words verbatim as chips; no status colors — nothing here is a
// judgment of progress.
function MilestoneItem({
  entry,
  onSelect,
}: {
  entry: NormalizedMeasure;
  onSelect: SelectMeasure;
}) {
  const target = [...entry.points].reverse().find((point) => point.kind === "target");
  const period =
    target?.period?.label ||
    entry.points.find((point) => point.period?.label)?.period?.label;

  return (
    <li className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2 py-2">
      <Circle className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <MeasureNameButton
          entry={entry}
          onSelect={onSelect}
          className="text-sm leading-6 text-foreground"
        />
        {target ? (
          <Badge variant="outline" className="shrink-0 font-normal text-muted-foreground">
            {target.value.raw}
          </Badge>
        ) : null}
        {period ? (
          <span className="shrink-0 font-cond text-[13px] font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            {period}
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function MilestoneRoadmap({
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
    <section aria-label="Milestones" className="flex flex-col gap-4">
      <SectionHeader
        title="Milestones"
        subtitle={`${entries.length} qualitative ${entries.length === 1 ? "commitment" : "commitments"}`}
      />
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group.goal?.id ?? "plan"} className="flex min-w-0 flex-col gap-1">
            <GoalHeading goal={group.goal} />
            <ShowAll items={group.entries} limit={8}>
              {(visible) => (
                <ul className="divide-y divide-border/60">
                  {visible.map((entry) => (
                    <MilestoneItem key={entry.measure.id} entry={entry} onSelect={onSelect} />
                  ))}
                </ul>
              )}
            </ShowAll>
          </div>
        ))}
      </div>
    </section>
  );
}
