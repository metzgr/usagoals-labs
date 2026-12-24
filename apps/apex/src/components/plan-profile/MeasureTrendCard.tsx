import { useState } from "react";
import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
} from "recharts";

import type { Measure } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { ChartContainer } from "@/components/ui/chart";
import { hasChartableMeasureTrend, measurePoints } from "@/lib/measure-analytics";
import { measuresAreCalledMeasures } from "@/lib/plan-jargon";
import { cn } from "@/lib/utils";

function measureTrendPoints(measure: Measure) {
  return measurePoints(measure)
    .filter((point) => point.period !== null)
    .map((point) => ({
      year: point.period!.label,
      numeric: point.value.numeric,
      label: point.value.raw,
      kind:
        point.kind === "baseline" ? "Baseline" : point.kind === "target" ? "Target" : "Actual",
      jargon: point.agencyLabel,
    }));
}

/** Shared measure visualization used by both plan profiles and catalog details. */
export function MeasureTrendCard({
  measure,
  onOpen,
  showHeader = true,
  showStats = true,
  className,
}: {
  measure: Measure;
  onOpen?: () => void;
  showHeader?: boolean;
  showStats?: boolean;
  className?: string;
}) {
  const [hoveredYear, setHoveredYear] = useState<string | null>(null);
  const points = measureTrendPoints(measure);
  const chartPoints = points.filter(
    (point): point is typeof point & { numeric: number } => point.numeric != null
  );
  if (!hasChartableMeasureTrend(measure)) return null;

  const qualitativePoints = points.filter((point) => point.numeric == null);
  const firstChartIndex = 0;
  const lastChartIndex = chartPoints.length - 1;
  let targetOrdinal = 0;
  const statLabels = chartPoints.map((point) => {
    if (point.kind === "Target") {
      targetOrdinal += 1;
      return point.jargon || `Target ${targetOrdinal}`;
    }
    return point.jargon || (point.kind === "Baseline" ? "Baseline" : "Actual");
  });
  const lastResultIndex = chartPoints.reduce(
    (latest, point, index) => (point.kind !== "Target" ? index : latest),
    0
  );
  const data = chartPoints.map((point, index) => ({
    ...point,
    actualValue: point.kind !== "Target" ? point.numeric : null,
    targetValue:
      point.kind === "Target" || index === lastResultIndex ? point.numeric : null,
  }));

  const renderPointLabel =
    (ownsPoint: (kind: string) => boolean) => (props: any) => {
      if (props.value == null) return null;
      const point = data[props.index];
      const show =
        point &&
        ownsPoint(point.kind) &&
        (props.index === firstChartIndex ||
          props.index === lastChartIndex ||
          point.year === hoveredYear);
      return show && point ? (
        <text
          x={props.x}
          y={(props.y ?? 0) - 20}
          textAnchor="middle"
          fontFamily="franklin-gothic-condensed, sans-serif"
          fontSize={16}
          fontWeight={600}
          fill="currentColor"
          stroke="#efeceb"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {point.label}
        </text>
      ) : null;
    };

  const renderDot = (props: any) => {
    if (props.value == null) return <g key={`${props.dataKey}-${props.index}`} />;
    const hovered = props.payload.year === hoveredYear;
    return (
      <g key={`${props.dataKey}-${props.index}`}>
        {hovered ? (
          <>
            <circle cx={props.cx} cy={props.cy} r={9.5} fill="#efeceb" />
            <circle
              cx={props.cx}
              cy={props.cy}
              r={7}
              fill="none"
              stroke="hsl(var(--foreground))"
              strokeWidth={1.4}
            />
          </>
        ) : null}
        <circle
          cx={props.cx}
          cy={props.cy}
          r={5}
          fill="currentColor"
          stroke="#efeceb"
          strokeWidth={2}
        />
      </g>
    );
  };

  return (
    <div className={className ?? "bg-muted/40"}>
      <div
        className={cn(
          showStats && "grid grid-cols-[minmax(0,1fr)_calc(100%/3.5_+_8px)]"
        )}
      >
        <div className="flex flex-col p-6">
          {showHeader ? (
            <>
              <Badge variant="outline" className="self-start border-taupe-300">
                {measuresAreCalledMeasures([measure]) ? "Measure" : "Indicator"}
              </Badge>
              {onOpen ? (
                <button
                  type="button"
                  className="mt-2 block text-left text-[15px] font-semibold leading-6 text-foreground decoration-1 underline-offset-4 hover:underline"
                  onClick={onOpen}
                >
                  {measure.name}
                </button>
              ) : (
                <p className="mt-2 text-[15px] font-semibold leading-6 text-foreground">
                  {measure.name}
                </p>
              )}
            </>
          ) : null}
          <div className="min-h-[15rem] flex-1 pb-5 pl-3 pr-6 pt-8">
            <div className="relative h-full w-full">
              <ChartContainer config={{}} className="h-full w-full [&_svg]:overflow-visible">
                <LineChart
                  data={data}
                  margin={{ top: 4, right: 12, bottom: 0, left: 12 }}
                  onMouseMove={(state: any) => setHoveredYear(state?.activeLabel ?? null)}
                  onMouseLeave={() => setHoveredYear(null)}
                >
                  <CartesianGrid
                    horizontal={false}
                    stroke="hsl(var(--border))"
                    syncWithTicks
                  />
                  {hoveredYear ? (
                    <ReferenceLine x={hoveredYear} stroke="#d1d5db" />
                  ) : null}
                  <XAxis
                    dataKey="year"
                    tickLine={false}
                    axisLine={{ stroke: "hsl(var(--foreground))", strokeWidth: 2 }}
                    tick={({ x, y, payload }: any) => (
                      <text
                        x={x}
                        y={y}
                        dy="0.71em"
                        textAnchor="middle"
                        fontSize={11}
                        style={{
                          fill:
                            payload.value === hoveredYear
                              ? "hsl(var(--foreground))"
                              : "hsl(var(--muted-foreground))",
                        }}
                      >
                        {payload.value}
                      </text>
                    )}
                    tickMargin={7}
                    interval={0}
                    padding={{ left: 16, right: 16 }}
                  />
                  <Line
                    type="natural"
                    dataKey="actualValue"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    dot={renderDot}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="actualValue"
                      content={renderPointLabel((kind) => kind !== "Target")}
                    />
                  </Line>
                  <Line
                    type="natural"
                    dataKey="targetValue"
                    stroke="currentColor"
                    strokeWidth={1.25}
                    strokeDasharray="2 3"
                    dot={renderDot}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="targetValue"
                      content={renderPointLabel((kind) => kind === "Target")}
                    />
                  </Line>
                </LineChart>
              </ChartContainer>
            </div>
          </div>
        </div>
        {showStats ? (
          <dl className="flex flex-col justify-center border-l border-border py-6">
            {chartPoints.map((point, index) => (
              <div
                key={`${point.year}-${point.kind}`}
                className={cn(
                  "flex max-h-20 flex-col justify-center py-4 pl-5 pr-6",
                  chartPoints.length > 4 && "min-h-16",
                  index < chartPoints.length - 1 && "border-b border-border"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">
                      {statLabels[index]}
                    </dt>
                    <dd className="mt-0.5 font-cond text-lg font-semibold text-foreground">
                      {point.label.replace(/\.0(?![0-9])/, "")}
                    </dd>
                  </div>
                  <dd className="relative flex items-center text-xs font-medium text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute right-full top-[calc(50%+1px)] mr-1 h-2 w-2 -translate-y-1/2 rounded-full bg-foreground",
                        hoveredYear === point.year ? "" : "hidden"
                      )}
                    />
                    {point.year}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {showStats && qualitativePoints.length > 0 ? (
        <dl className="border-t border-border px-6 py-4 text-sm">
          {qualitativePoints.map((point, index) => (
            <div
              key={`${point.year}-${point.kind}-${index}`}
              className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 py-1.5"
            >
              <dt className="text-xs font-medium text-muted-foreground">
                {point.year} {point.kind}
              </dt>
              <dd className="min-w-0 break-words font-medium leading-5 text-foreground">
                {point.label}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
