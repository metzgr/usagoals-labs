import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";

import type { Goal, Measure } from "@/api/client";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import { cleanGoalNumber, goalTierLabel, pluralizeLabel } from "@/lib/goal-labels";
import { ChartContainer } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import {
  MeasureNameButton,
  ShowAll,
  GoalSection,
  displayUnit,
  groupByGoal,
  type SelectMeasure,
} from "./shared";

export type MeasuresDetail = "less" | "more";

interface TrajectoryDatum {
  label: string;
  raw: string;
  // Split series: solid = recorded results (baseline/actual), dashed = target
  // commitments — the same convention as the Narrative's MeasureTrendCard.
  resultValue: number | null;
  targetValue: number | null;
}

function trajectoryData(entry: NormalizedMeasure): TrajectoryDatum[] {
  const points = entry.numericPoints;
  const lastResultIndex = points.reduce(
    (latest, point, index) => (point.kind !== "target" ? index : latest),
    -1
  );
  return points.map((point, index) => ({
    label: point.period?.label ?? "",
    raw: point.value.raw,
    resultValue: point.kind !== "target" ? point.value.numeric : null,
    // The dashed target series anchors at the last recorded result so the
    // projection connects to it.
    targetValue:
      point.kind === "target" || index === lastResultIndex ? point.value.numeric : null,
  }));
}

// Targets render as a dotted line in the same foreground ink as recorded
// results; the dash pattern alone marks the commitment.

/** The trajectory line chart on its own — shared by the small-multiple cards
 * and the measure detail drawer. */
export function TrajectoryChart({
  entry,
  className,
}: {
  entry: NormalizedMeasure;
  className?: string;
}) {
  const data = useMemo(() => trajectoryData(entry), [entry]);
  const [hovered, setHovered] = useState<string | null>(null);

  // Endpoint-only direct labels; the hovered point's label joins them.
  const labelFor = (index: number): string | null => {
    const datum = data[index];
    if (!datum) return null;
    if (index === 0 || index === data.length - 1 || datum.label === hovered) {
      return datum.raw;
    }
    return null;
  };

  const renderLabel = (owns: (datum: TrajectoryDatum) => boolean) => (props: any) => {
    if (props.value == null) return null;
    const datum = data[props.index];
    if (!datum || !owns(datum)) return null;
    const text = labelFor(props.index);
    return text ? (
      <text
        x={props.x}
        y={(props.y ?? 0) - 14}
        textAnchor={props.index === 0 ? "start" : props.index === data.length - 1 ? "end" : "middle"}
        fontFamily="franklin-gothic-condensed, sans-serif"
        fontSize={15}
        fontWeight={600}
        fill="hsl(var(--foreground))"
        stroke="var(--trajectory-surface, hsl(var(--background)))"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {text}
      </text>
    ) : null;
  };

  const renderDot =
    (color: string, owns: (datum: TrajectoryDatum) => boolean) => (props: any) => {
      const datum = data[props.index];
      if (props.value == null || !datum || !owns(datum)) {
        return <g key={`${props.dataKey}-${props.index}`} />;
      }
      const active = datum.label === hovered;
      return (
        <circle
          key={`${props.dataKey}-${props.index}`}
          cx={props.cx}
          cy={props.cy}
          r={active ? 5 : 3.5}
          fill={color}
          stroke="var(--trajectory-surface, hsl(var(--background)))"
          strokeWidth={2}
        />
      );
    };
  // The anchor point (last recorded result) appears in both series — it
  // belongs to the recorded ink, not the target gold.
  const ownsResult = (datum: TrajectoryDatum) => datum.resultValue != null;
  const ownsTarget = (datum: TrajectoryDatum) =>
    datum.resultValue == null && datum.targetValue != null;

  const canChart = entry.numericPoints.length > 0;

  return (
    <div className={cn("relative", className)}>
    <ChartContainer
      config={{}}
      className="h-full w-full aspect-auto [&_svg]:overflow-visible"
      role="img"
      aria-label={`${entry.measure.name}: ${
        canChart
          ? entry.numericPoints
              .map((point) => `${point.period?.label ?? ""} ${point.value.raw}`)
              .join(", ")
          : "no data"
      }`}
    >
      <ComposedChart
        data={data}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
        onMouseMove={(state: any) => setHovered(state?.activeLabel ?? null)}
        onMouseLeave={() => setHovered(null)}
      >
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          // Period labels stay pinned to the card's content edges: the
          // first/last ticks are inset by the 16px data padding, so shift
          // them back out and anchor start/end so nothing extends past.
          tick={(props: any) => {
            const isFirst = props.payload.value === data[0]?.label;
            const isLast = props.payload.value === data[data.length - 1]?.label;
            return (
              <text
                x={isFirst ? props.x - 16 : isLast ? props.x + 16 : props.x}
                y={props.y}
                dy={8}
                fontSize={10}
                fontWeight={500}
                fill="hsl(var(--muted-foreground))"
                textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
              >
                {props.payload.value}
              </text>
            );
          }}
          // Endpoint ticks always; the hovered point's period joins them so
          // a dot hover reveals its x value too.
          ticks={Array.from(
            new Set(
              [
                data[0]?.label,
                hovered &&
                hovered !== data[0]?.label &&
                hovered !== data[data.length - 1]?.label
                  ? hovered
                  : null,
                data[data.length - 1]?.label,
              ].filter((tick): tick is string => Boolean(tick))
            )
          )}
          interval={0}
          padding={{ left: 16, right: 16 }}
          // Just enough band for the 10px labels — the default 30px leaves
          // dead space under them.
          height={20}
        />
        {/* Top padding must absorb the value label that rides ~22px above
            the highest point — anything less and the top gap optically
            collapses while the bottom (which gains the period-label band)
            looks larger. */}
        <YAxis hide domain={["auto", "auto"]} padding={{ top: 40, bottom: 8 }} />
        <Line
          type="monotone"
          dataKey="resultValue"
          stroke="hsl(var(--foreground))"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="targetValue"
          stroke="hsl(var(--foreground))"
          strokeWidth={1.5}
          strokeDasharray="2 3"
          dot={false}
          isAnimationActive={false}
        />
        {/* Overlay pass: SVG stacks by draw order, so dots and value labels
            render after both strokes — otherwise the dotted target line
            crosses the result series' labels and dots. */}
        <Line
          type="monotone"
          dataKey="resultValue"
          stroke="none"
          dot={renderDot("hsl(var(--foreground))", ownsResult)}
          isAnimationActive={false}
        >
          <LabelList dataKey="resultValue" content={renderLabel(ownsResult)} />
        </Line>
        <Line
          type="monotone"
          dataKey="targetValue"
          stroke="none"
          dot={renderDot("hsl(var(--foreground))", ownsTarget)}
          isAnimationActive={false}
        >
          <LabelList dataKey="targetValue" content={renderLabel(ownsTarget)} />
        </Line>
      </ComposedChart>
    </ChartContainer>
    {!canChart ? (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">
          No data
        </span>
      </div>
    ) : null}
    </div>
  );
}

/** Kind + title for a measure's direct parent — the same derivation the
 * org profile uses for its element groups: the plan's own label for the
 * element, an "Objective 1.1" locator, or the goal itself as fallback. */
export function elementGroupMeta(entry: NormalizedMeasure): {
  kind: string;
  number: string;
  title: string;
} {
  const rawKind = entry.element
    ? entry.element.agency_label || entry.element.element_type.replace(/_/g, " ")
    : entry.objective
      ? `Objective ${entry.objective.number || ""}`.trim()
      : entry.goal
        ? goalTierLabel(entry.goal)
        : "Plan-wide";
  const kind = rawKind.charAt(0).toUpperCase() + rawKind.slice(1);
  const localElementOrdinal = entry.element?.number
    || (entry.element?.sequence != null
      && entry.element.sequence > 0
      && entry.element.sequence < 100
      ? String(entry.element.sequence)
      : "");
  // Goal-like elements beneath an objective roll up into the objective's
  // measure folder; the tree exposes that parent as 1.1, 1.2, etc.
  const elementOrdinal = entry.element?.element_type === "subgoal"
    ? entry.objective?.number || localElementOrdinal
    : localElementOrdinal;
  const parentNumber = elementOrdinal
    || entry.objective?.number
    || (entry.goal ? cleanGoalNumber(entry.goal.number) : "");
  const title = entry.element?.element_type === "subgoal" && entry.objective
    ? entry.objective.title
    : entry.element?.title || entry.objective?.title || entry.goal?.title || kind;
  return { kind, number: parentNumber, title };
}

/** Stable key for grouping measures under their parent element/objective. */
export function elementGroupKey(entry: NormalizedMeasure): string {
  if (entry.element?.element_type === "subgoal" && entry.objective) {
    return `objective-${entry.objective.id}`;
  }
  if (entry.element) return `element-${entry.element.id}`;
  if (entry.objective) return `objective-${entry.objective.id}`;
  return "goal";
}

/** Hierarchy-first folder ordering. Dashboard inputs are partitioned by data
 * richness, so encounter order does not reliably match the strategy tree. */
export function measureFolderOrderKey(entry: NormalizedMeasure): string {
  const goalNumber = entry.goal ? cleanGoalNumber(entry.goal.number) : "";
  const objectiveNumber = entry.objective?.number || "";
  const elementNumber = entry.element?.number
    || (entry.element?.sequence != null
      && entry.element.sequence > 0
      && entry.element.sequence < 100
      ? String(entry.element.sequence)
      : "");
  if (entry.element?.element_type === "subgoal") {
    return objectiveNumber || [goalNumber, elementNumber].filter(Boolean).join(".");
  }
  if (entry.element) {
    return [objectiveNumber || goalNumber, elementNumber].filter(Boolean).join(".");
  }
  return objectiveNumber || goalNumber;
}

function compareMeasureFolderEntries(left: NormalizedMeasure, right: NormalizedMeasure): number {
  return measureFolderOrderKey(left).localeCompare(measureFolderOrderKey(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}


/** Goal-level measure container. The folder outline (cap, shoulder,
 * body border) shows while the folder crosses the viewport's middle
 * band or is hovered — and permanently on the page's first folder,
 * teaching the shape — with no fill change. */
export function MeasureFolder({
  label,
  alwaysOutlined = false,
  children,
}: {
  label?: ReactNode;
  alwaysOutlined?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (alwaysOutlined) return;
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([intersection]) => setActive(intersection.isIntersecting),
      { rootMargin: "-35% 0px -45% 0px", threshold: 0 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [alwaysOutlined]);
  const outlined = alwaysOutlined || active;
  const borderOutline = outlined
    ? "border-border"
    : "border-transparent group-hover:border-border";
  const strokeOutline = outlined
    ? "text-border"
    : "text-transparent group-hover:text-border";
  return (
    <div ref={ref} className="group relative pt-6">
      {/* The tab overlaps the body's top border by 1px and is filled with
          the page color, so the border under the lip disappears and tab +
          body read as one seamless folder outline. */}
      <div className="absolute left-0 top-0 z-10 flex h-[calc(1.5rem+1px)] max-w-[80%]">
        {/* The flat cap doubles as the lip's metadata slot; long titles
            truncate before they can reach the shoulder. The label seat is
            1px so the caps rest directly on the seam line. */}
        <div
          className={cn(
            "flex min-w-0 items-end rounded-tl-md border-l border-t bg-background pb-px pl-3.5 pr-2 transition-colors duration-300",
            borderOutline
          )}
        >
          {label}
        </div>
        <svg
          viewBox="0 0 40 25"
          focusable="false"
          aria-hidden="true"
          className={cn("h-full w-10 shrink-0 transition-colors duration-300", strokeOutline)}
        >
          <path d="M 0 0 H 5 Q 14 0 18 5.5 L 30 19.5 Q 35 24 40 25 H 0 Z" fill="hsl(var(--background))" />
          <path
            d="M 0 0.5 H 5 Q 14 0.5 18 5.5 L 30 19.5 Q 35 23.5 40 24.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>
      </div>
      <div
        className={cn(
          "relative flex flex-col gap-3 rounded-b-md rounded-tr-md border px-3.5 pb-3.5 pt-[18px] transition-colors duration-300",
          borderOutline
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Compact small-multiple card (the "Less detail" layout). The card is a
 * subgrid item: its four rows (title / unit / divider / chart) share the
 * parent grid's row tracks, so a row of cards reserves exactly the
 * tallest neighbor's title height — one line when every title is short,
 * three only when someone actually needs it. */
function TrajectoryCard({
  entry,
  onSelect,
}: {
  entry: NormalizedMeasure;
  onSelect: SelectMeasure;
}) {
  return (
    // The label/dot halos match this lighter card surface.
    <article className="row-span-4 grid min-w-0 [grid-template-rows:subgrid] gap-y-1 rounded-md bg-muted/60 p-4 [--trajectory-surface:color-mix(in_srgb,hsl(var(--muted))_60%,hsl(var(--background)))]">
      <MeasureNameButton
        entry={entry}
        onSelect={onSelect}
        className="line-clamp-3 text-sm font-medium leading-5 text-foreground"
      />
      {/* Single line (kept even when there's no unit) so the header height —
          and the divider below — stays identical across a row of cards. */}
      <p className="mt-0.5 truncate text-xs text-foreground/70">
        {entry.measure.unit ? displayUnit(entry.measure.unit) : "\u00A0"}
      </p>
      {/* Full-bleed divider: negative margins cancel the card padding. */}
      <div className="-mx-4 mt-2 h-px self-end bg-border" />
      <TrajectoryChart entry={entry} className="h-36" />
    </article>
  );
}

/** Tiny trend glyph for the list view: recorded results solid, targets
 * dotted — the big chart's ink at postage-stamp size. */
function TargetSparkline({ entry }: { entry: NormalizedMeasure }) {
  const data = trajectoryData(entry);
  const known = data
    .map((datum) => datum.resultValue ?? datum.targetValue)
    .filter((value): value is number => value != null);
  if (known.length === 0) {
    return <span className="text-xs text-muted-foreground">No data</span>;
  }
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const W = 88;
  const H = 24;
  const PAD = 3;
  const x = (index: number) =>
    data.length === 1 ? W / 2 : PAD + (index * (W - PAD * 2)) / (data.length - 1);
  const y = (value: number) => H - PAD - ((value - min) / span) * (H - PAD * 2);
  const line = (key: "resultValue" | "targetValue") =>
    data
      .map((datum, index) =>
        datum[key] != null ? `${x(index)},${y(datum[key] as number)}` : null
      )
      .filter((point): point is string => Boolean(point))
      .join(" ");
  const result = line("resultValue");
  const target = line("targetValue");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-6 w-[88px] max-w-full" aria-hidden="true">
      {result ? (
        <polyline points={result} fill="none" stroke="hsl(var(--foreground))" strokeWidth="1.5" />
      ) : null}
      {target ? (
        <polyline
          points={target}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />
      ) : null}
    </svg>
  );
}

export interface MeasureListRow {
  entry: NormalizedMeasure;
  start?: string;
  firstTarget?: string;
  finalTarget?: string;
  targetCount: number;
  period?: string;
  hasTrend: boolean;
}

/** Derive table endpoints from semantic point kinds, never array position.
 * A recorded baseline/actual may start the sequence; target-only plans begin
 * at Target 1 instead of being mislabeled as having a Start value. */
export function buildMeasureListRows(entries: NormalizedMeasure[]): MeasureListRow[] {
  return entries.map((entry) => {
    const recorded = entry.points.filter((point) => point.kind !== "target");
    const targets = entry.points.filter((point) => point.kind === "target");
    const startPoint = recorded[0];
    const firstTarget = targets[0];
    const finalTarget = targets[targets.length - 1];
    const firstPeriod = startPoint?.period?.label ?? firstTarget?.period?.label;
    const finalPeriod = finalTarget?.period?.label ?? startPoint?.period?.label;
    const period =
      firstPeriod && finalPeriod
        ? firstPeriod === finalPeriod
          ? firstPeriod
          : `${firstPeriod}–${finalPeriod}`
        : firstPeriod ?? finalPeriod;

    return {
      entry,
      start: startPoint?.value.raw,
      firstTarget: firstTarget?.value.raw,
      finalTarget: finalTarget?.value.raw,
      targetCount: targets.length,
      period,
      hasTrend: entry.numericPoints.length > 0,
    };
  });
}

/** List-view table card: one full-width surface per folder in the measure
 * cards' taupe, rows split by the same divider running end to end. Columns
 * are modular — a column only appears when at least one row in this folder
 * has data for it. Cap the title column so values stay close to the
 * measure name even when the folder fills an ultrawide pane. */
function MeasureListTable({
  entries,
  onSelect,
}: {
  entries: NormalizedMeasure[];
  onSelect: SelectMeasure;
}) {
  const rows = buildMeasureListRows(entries);
  const targetCount = Math.max(0, ...rows.map((row) => row.targetCount));
  const showStart = rows.some((row) => row.start);
  const showFirstTarget = targetCount > 0;
  const showFinalTarget = targetCount > 1;
  const showPeriod = rows.some((row) => row.period);
  const showTrend = rows.some((row) => row.hasTrend);
  // Size tracks against the pane so the sidebar can't squeeze the name away.
  const valueColumn = "min(10%,6.5rem)";
  const template = [
    "minmax(0,42rem)",
    showStart && valueColumn,
    showFirstTarget && valueColumn,
    showFinalTarget && valueColumn,
    showPeriod && "min(18%,11rem)",
    showTrend && valueColumn,
  ]
    .filter(Boolean)
    .join(" ");
  const headers = [
    "Measure",
    showStart && "Start",
    showFirstTarget && (showFinalTarget ? "Target 1" : "Target"),
    showFinalTarget && `Target ${targetCount}`,
    showPeriod && "Period",
    showTrend && "Trend",
  ].filter((header): header is string => Boolean(header));
  const gridStyle = { "--list-cols": template } as React.CSSProperties;
  const gridClass = "gap-x-[min(2%,1.5rem)] sm:[grid-template-columns:var(--list-cols)]";

  return (
    <div className="min-w-0 rounded-md bg-muted/60 [overflow-wrap:anywhere]">
      <div className={cn("hidden px-5 pb-1.5 pt-2 sm:grid", gridClass)} style={gridStyle}>
        {headers.map((label) => (
          <span
            key={label}
            className="text-[13px] font-medium leading-5 text-foreground"
          >
            {label}
          </span>
        ))}
      </div>
      <div className="divide-y divide-border/60 border-t border-taupe-400/60">
        {rows.map(({ entry, start, firstTarget, finalTarget, targetCount: rowTargetCount, period, hasTrend }) => (
          <div
            key={entry.measure.id}
            className={cn("grid items-center gap-y-1 px-5 py-2", gridClass)}
            style={gridStyle}
          >
            <div className="min-w-0">
              <MeasureNameButton
                entry={entry}
                onSelect={onSelect}
                className="text-[13px] font-normal leading-5 text-foreground"
              />
            </div>
            {showStart ? (
              <span className="font-cond text-sm font-semibold text-foreground">
                {start ?? "—"}
              </span>
            ) : null}
            {showFirstTarget ? (
              <span className="font-cond text-sm font-semibold text-foreground">
                {firstTarget ?? "—"}
              </span>
            ) : null}
            {showFinalTarget ? (
              <span className="font-cond text-sm font-semibold text-foreground">
                {rowTargetCount === targetCount ? (finalTarget ?? "—") : "—"}
              </span>
            ) : null}
            {showPeriod ? (
              <span className="text-xs text-foreground/70">{period ?? "—"}</span>
            ) : null}
            {showTrend ? (
              hasTrend ? (
                <TargetSparkline entry={entry} />
              ) : (
                <span className="text-xs text-muted-foreground">No data</span>
              )
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TrajectoriesSection({
  entries,
  onSelect,
  detail = "less",
  onDetailChange,
  onGoToGoalNarrative,
}: {
  entries: NormalizedMeasure[];
  onSelect: SelectMeasure;
  detail?: MeasuresDetail;
  onDetailChange?: (detail: MeasuresDetail) => void;
  onGoToGoalNarrative?: (goal: Goal) => void;
}) {
  if (entries.length === 0) return null;
  const groups = groupByGoal(entries);
  const tierNoun = goalTierLabel(entries.find((entry) => entry.goal)?.goal);
  const title = `By ${pluralizeLabel(tierNoun).toLowerCase()}`;

  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-baseline gap-3">
          <span className="text-xs font-normal text-muted-foreground">
            As of{" "}
            {new Date().toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {onDetailChange ? (
            <ToggleGroup
              type="single"
              size="sm"
              value={detail}
              onValueChange={(value) => {
                if (value === "less" || value === "more") onDetailChange(value);
              }}
              className="shrink-0"
            >
              <ToggleGroupItem
                value="more"
                aria-label="List"
                className="h-7 px-2.5 text-xs hover:text-foreground"
              >
                List
              </ToggleGroupItem>
              <ToggleGroupItem
                value="less"
                aria-label="Cards"
                className="h-7 px-2.5 text-xs hover:text-foreground"
              >
                Cards
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}
        </div>
      </header>
      {groups.map((group, groupIndex) => {
        // One folder per unique direct parent (element, objective, or the
        // goal itself) — the org-profile grouping, organized under goals.
        const buckets = group.entries
          .reduce<Array<{ key: string; entries: NormalizedMeasure[] }>>(
            (acc, entry) => {
              const key = elementGroupKey(entry);
              const bucket = acc.find((candidate) => candidate.key === key);
              if (bucket) bucket.entries.push(entry);
              else acc.push({ key, entries: [entry] });
              return acc;
            },
            []
          )
          .sort((left, right) => compareMeasureFolderEntries(left.entries[0], right.entries[0]));
        return (
          // pb-6 keeps a clear break between one goal's last card row and the
          // next goal's divider.
          <GoalSection key={group.goal?.id ?? "plan"} goal={group.goal}>
            {buckets.map((bucket, bucketIndex) => {
              const meta = elementGroupMeta(bucket.entries[0]);
              return (
                <MeasureFolder
                  key={bucket.key}
                  alwaysOutlined={
                    (groupIndex === 0 && bucketIndex === 0) ||
                    (groupIndex === groups.length - 1 &&
                      bucketIndex === buckets.length - 1)
                  }
                  label={
                    <span className="-mb-[2px] flex min-w-0 items-baseline font-cond text-xs uppercase leading-none tracking-[0.02em] text-muted-foreground">
                      {meta.number ? (
                        <span className="mr-[6px] shrink-0 font-medium">{meta.number}</span>
                      ) : null}
                      <span className="truncate font-semibold">{meta.title}</span>
                    </span>
                  }
                >
                  {detail === "more" ? (
                    <MeasureListTable entries={bucket.entries} onSelect={onSelect} />
                  ) : (
                  <ShowAll items={bucket.entries} limit={8}>
                    {(visible) => (
                        // Cards cap at 34rem: lone cards stop there, pairs sit
                        // two-up at the cap. Exactly four stay a 2x2 quadrant;
                        // three or five-plus flow the 3-col grid.
                        <div
                          className={cn(
                            "grid gap-3.5 [grid-template-columns:minmax(0,34rem)]",
                            visible.length >= 2 &&
                              "sm:[grid-template-columns:repeat(2,minmax(0,34rem))]",
                            visible.length !== 4 &&
                              visible.length >= 3 &&
                              "xl:[grid-template-columns:repeat(3,minmax(0,34rem))]"
                          )}
                        >
                          {visible.map((entry) => (
                            <TrajectoryCard
                              key={entry.measure.id}
                              entry={entry}
                              onSelect={onSelect}
                            />
                          ))}
                        </div>
                      )
                    }
                  </ShowAll>
                  )}
                </MeasureFolder>
              );
            })}
          </GoalSection>
        );
      })}
    </section>
  );
}
