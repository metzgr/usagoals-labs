import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

import type { Measure } from "@/api/client";
import { capitalizeInitial } from "@/lib/display-text";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TrajectoryChart } from "./TrajectoriesSection";
import { pointLabel, type SelectMeasure } from "./shared";

function HierarchyRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 py-2.5">
      <dt className="text-[13px] font-medium leading-5 text-foreground">{label}</dt>
      <dd className="text-[13px] leading-5 text-foreground">{value}</dd>
    </div>
  );
}

/**
 * Right-hand drawer with a measure's full story — hierarchy, values as
 * extracted, plan-published metadata — plus the jump into the Narrative for
 * readers who want the surrounding text. Dashboard clicks land here first so
 * exploring measures never yanks the reader out of the dashboard.
 */
export function MeasureDetailSheet({
  entry,
  measureNoun,
  onOpenChange,
  onGoToNarrative,
  renderMeasureTrend,
  goToLabel = "Go to Narrative",
  loadingContent,
  pendingTitle = "Measure details",
}: {
  entry: NormalizedMeasure | null;
  measureNoun: string;
  onOpenChange: (open: boolean) => void;
  onGoToNarrative: SelectMeasure;
  renderMeasureTrend?: (measure: Measure) => ReactNode;
  /** Footer CTA text — hosts outside the plan narrative relabel the jump. */
  goToLabel?: string;
  /** Keeps the drawer mounted while a host resolves the full measure record. */
  loadingContent?: ReactNode;
  pendingTitle?: string;
}) {
  if (!entry && loadingContent === undefined) {
    return <Sheet open={false} onOpenChange={onOpenChange} />;
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {entry ? (
          <MeasureDetailContent
            entry={entry}
            measureNoun={measureNoun}
            onGoToNarrative={onGoToNarrative}
            renderMeasureTrend={renderMeasureTrend}
            goToLabel={goToLabel}
          />
        ) : (
          <>
            <SheetHeader className="space-y-3 p-6 pb-0 text-left">
              <SheetTitle className="sr-only">{pendingTitle}</SheetTitle>
            </SheetHeader>
            <div className="p-6">{loadingContent}</div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function MeasureDetailContent({
  entry,
  measureNoun,
  onGoToNarrative,
  renderMeasureTrend,
  goToLabel,
}: {
  entry: NormalizedMeasure;
  measureNoun: string;
  onGoToNarrative: SelectMeasure;
  renderMeasureTrend?: (measure: Measure) => ReactNode;
  goToLabel: string;
}) {
  const { measure } = entry;
  const objectiveName = entry.objective
    ? [entry.objective.number, entry.objective.title].filter(Boolean).join(" ")
    : undefined;
  const goalName = entry.goal
    ? [
        entry.goal.number && !/^goal/i.test(entry.goal.number)
          ? `Goal ${entry.goal.number}`
          : entry.goal.number,
        entry.goal.title,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  const elementName = entry.element
    ? [
        entry.element.agency_label || entry.element.element_type.replace(/_/g, " "),
        entry.element.title,
      ]
        .filter(Boolean)
        .join(": ")
    : undefined;

  const metadata: Array<[string, string | undefined]> = [
    ["Data source", measure.data_source],
    ["Historical trends", measure.historical_trends],
    ["Target setting", measure.target_setting_method],
    ["Rationale", measure.rationale],
  ];

  return (
    <>
      <SheetHeader className="space-y-3 p-6 pb-0 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {entry.kind === "metric"
              ? measureNoun.charAt(0).toUpperCase() + measureNoun.slice(1)
              : "Milestone"}
          </Badge>
        </div>
        <SheetTitle className="!mt-4 font-manuka text-5xl font-bold leading-[1.1] text-foreground">
          {capitalizeInitial(measure.name)}
        </SheetTitle>
        {measure.unit ? (
          <p className="!mt-2 font-schoolbook text-xl italic leading-7 tracking-[-0.03em] text-foreground/80">
            {measure.unit.charAt(0).toUpperCase() + measure.unit.slice(1)}
          </p>
        ) : null}
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-6 p-6">
          {/* The narrative's trend card, chart only — the stats live in the
              table right below. Full-bleed: the card runs edge to edge while
              its inner padding keeps the plot at the content width. */}
          {entry.points.length > 0 ? (
            <div className="-mx-6">
              {(renderMeasureTrend ? renderMeasureTrend(measure) : null) ??
                (entry.numericPoints.length >= 2 ? (
                  <TrajectoryChart entry={entry} className="h-36 px-6" />
                ) : null)}
            </div>
          ) : null}

          {entry.points.length > 0 ? (
            <div className="min-w-0 rounded-md bg-muted/60">
              <div className="grid grid-cols-[minmax(0,1fr)_6rem_5.5rem] gap-x-6 px-5 pb-1.5 pt-2">
                {["Level", "Value", "Period"].map((label) => (
                  <span key={label} className="text-[13px] font-medium leading-5 text-foreground">
                    {label}
                  </span>
                ))}
              </div>
              <dl className="divide-y divide-border/60 border-t border-taupe-400/60">
                {entry.points.map((point, index) => (
                  <div
                    key={`${point.instanceId ?? index}-${point.kind}`}
                    className="grid grid-cols-[minmax(0,1fr)_6rem_5.5rem] items-baseline gap-x-6 px-5 py-2"
                  >
                    <dt className="text-[13px] font-normal leading-5 text-muted-foreground">
                      {pointLabel(entry, index)}
                    </dt>
                    <dd className="font-cond text-sm font-semibold text-foreground">
                      {point.value.raw}
                    </dd>
                    <dd className="text-xs text-foreground/70">
                      {point.period?.label ?? "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          {measure.description ? (
            <p className="w-full text-sm font-normal leading-6 text-muted-foreground">
              {measure.description}
            </p>
          ) : null}

          {/* Full-bleed rule above the context table, data or not. */}
          <div aria-hidden="true" className="-mx-6 h-px bg-border" />

          {/* Context table: where the measure lives in the plan, then the
              plan-published metadata, one key-value grid. */}
          <dl className="-my-2.5 flex flex-col divide-y divide-border/60">
            <HierarchyRow label="Goal" value={goalName} />
            <HierarchyRow label="Objective" value={objectiveName} />
            <HierarchyRow label="Element" value={elementName} />
            {measure.source_page ? (
              <HierarchyRow label="Source" value={`Page ${measure.source_page}`} />
            ) : null}
            {metadata.map(([label, value]) =>
              value ? <HierarchyRow key={label} label={label} value={value} /> : null
            )}
          </dl>
      </div>

      <SheetFooter className="sticky bottom-0 border-t border-taupe-400/70 bg-background p-4">
        <Button
          type="button"
          className="w-full gap-2 text-base font-medium"
          onClick={() => onGoToNarrative(entry)}
        >
          {goToLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </SheetFooter>
    </>
  );
}
