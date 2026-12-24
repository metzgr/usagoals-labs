import { useState, type ReactNode } from "react";
import { Sparkle } from "lucide-react";

import type { Goal } from "@/api/client";
import { cleanGoalNumber } from "@/lib/goal-labels";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SelectMeasure = (entry: NormalizedMeasure) => void;

export function GoalNumberCircle({
  number,
  className,
}: {
  number?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-goal-number-circle
      className={cn(
        "flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white px-1 font-serif text-[13px] font-bold proportional-nums text-foreground",
        className
      )}
    >
      {cleanGoalNumber(number ?? undefined) || "G"}
    </span>
  );
}

/** Outline astroid marker shared by pinned and plan-wide priorities. */
export function PriorityMarkerIcon() {
  return <Sparkle aria-hidden="true" className="h-3 w-3" />;
}

export function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
        {title}
      </h2>
      {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}

export function MeasureNameButton({
  entry,
  onSelect,
  className,
}: {
  entry: NormalizedMeasure;
  onSelect?: SelectMeasure;
  className?: string;
}) {
  if (!onSelect) {
    return <span className={className}>{entry.measure.name}</span>;
  }
  return (
    <button
      type="button"
      className={cn("text-left underline-offset-4 hover:underline", className)}
      onClick={() => onSelect(entry)}
    >
      {entry.measure.name}
    </button>
  );
}

/** Goal group heading — mirrors the narrative landing page's goals list.
 * Sticky so the current goal stays visible while scrolling its group,
 * locking in just under the pane's sticky search/filter header. The profile
 * pane measures that toolbar and publishes its height as a CSS custom
 * property so wrapped filters cannot cover a heading at narrower widths. */
export function GoalHeading({
  goal,
  stickyTop,
  stickyDivider = true,
}: {
  goal?: Goal;
  stickyTop?: string;
  stickyDivider?: boolean;
}) {
  const number = goal ? cleanGoalNumber(goal.number) : "";
  return (
    <div
      className={cn(
        "sticky z-[15] flex items-center gap-3 bg-background pb-2 pt-[18px]",
        stickyDivider && "border-t-[3px] border-foreground",
        stickyTop
      )}
      style={
        stickyTop
          ? undefined
          : { top: "var(--plan-profile-sticky-offset, 110px)" }
      }
    >
      {number ? (
        <GoalNumberCircle number={number} />
      ) : !goal ? (
        // Plan-wide priorities get the same marker as pinned goals.
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-foreground"
        >
          <PriorityMarkerIcon />
        </span>
      ) : null}
      <h3 className="min-w-0 flex-1 truncate text-[17px] font-semibold leading-[26px] text-foreground">
        {goal ? goal.title : "Plan-wide"}
      </h3>
    </div>
  );
}

/**
 * Goal section used by the Measures and Connections views. The section rule
 * belongs to the scrolling group rather than the sticky heading, so it marks
 * the natural boundary between goals without pinning beneath the toolbar.
 */
export function GoalSection({
  goal,
  children,
  stickyTop,
  className,
}: {
  goal?: Goal;
  children: ReactNode;
  stickyTop?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-t-[3px] border-foreground pb-6",
        className
      )}
    >
      <GoalHeading goal={goal} stickyTop={stickyTop} stickyDivider={false} />
      {children}
    </div>
  );
}

export function goalLabel(goal?: Goal): string {
  if (!goal) return "Plan-wide";
  const number = goal.number?.trim();
  if (!number) return goal.title;
  const prefixed = /^[a-z]/i.test(number) ? number : `Goal ${number}`;
  return `${prefixed} · ${goal.title}`;
}

export interface GoalGroup {
  goal?: Goal;
  entries: NormalizedMeasure[];
}

/** Group entries by owning goal, preserving traversal order; measures with
 * no goal context (document-level elements) lead under "Plan-wide" — they
 * are plan-level priorities. */
export function groupByGoal(entries: NormalizedMeasure[]): GoalGroup[] {
  const groups: GoalGroup[] = [];
  const byKey = new Map<number | "none", GoalGroup>();
  for (const entry of entries) {
    const displayGoal = entry.groupGoal ?? entry.goal;
    const key = displayGoal?.id ?? "none";
    let group = byKey.get(key);
    if (!group) {
      group = { goal: displayGoal, entries: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.entries.push(entry);
  }
  // Plan-wide (goal-less) group leads regardless of encounter order.
  return [...groups.filter((g) => !g.goal), ...groups.filter((g) => g.goal)];
}

/** Render `children(visible)` with a "Show all" toggle past `limit` items. */
export function ShowAll<T>({
  items,
  limit,
  children,
}: {
  items: T[];
  limit: number;
  children: (visible: T[]) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const overflowing = items.length > limit;
  const visible = expanded || !overflowing ? items : items.slice(0, limit);
  return (
    <>
      {children(visible)}
      {overflowing ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      ) : null}
    </>
  );
}

/** Human label for a measure point in "values as extracted" lists: the
 * plan's own agency label when present, else Baseline / Target n / Actual. */
export function pointLabel(entry: NormalizedMeasure, index: number): string {
  const point = entry.points[index];
  if (point.agencyLabel) return point.agencyLabel;
  if (point.kind === "target") {
    const targetOrdinal = entry.points
      .slice(0, index + 1)
      .filter((p) => p.kind === "target" && !p.agencyLabel).length;
    const totalTargets = entry.points.filter((p) => p.kind === "target").length;
    return totalTargets > 1 ? `Target ${targetOrdinal}` : "Target";
  }
  return point.kind === "baseline" ? "Baseline" : "Actual";
}

/** Display form of an extracted unit for card subtitles (raw strings stay
 * untouched everywhere data is shown): "of requests…" reads as "% of
 * requests…", "new firearms seized" as "More firearms seized". */
export function displayUnit(raw: string): string {
  const value = raw.trim();
  if (/^of\s/i.test(value)) return `% of${value.slice(2)}`;
  const reworded = /^new\s/i.test(value) ? `more${value.slice(3)}` : value;
  return reworded.charAt(0).toUpperCase() + reworded.slice(1);
}

/** Match a measure against the pane's search query (name + description). */
export function matchesQuery(entry: NormalizedMeasure, query: string): boolean {
  if (!query) return true;
  const haystack = `${entry.measure.name} ${entry.measure.description ?? ""}`.toLowerCase();
  return haystack.includes(query.toLowerCase());
}
