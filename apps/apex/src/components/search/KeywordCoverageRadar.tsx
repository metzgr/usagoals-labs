import { curveLinearClosed, lineRadial, scaleLinear } from "d3";

import type { SearchCounts } from "@/api/client";

const GOLD = "#c9ae62";
const AXIS_KEYS = ["agencies", "plans", "goals", "objectives", "measures"] as const;
const LABELS: Record<(typeof AXIS_KEYS)[number], string> = {
  agencies: "Agencies",
  plans: "Plans",
  goals: "Goals",
  objectives: "Objectives",
  measures: "Measures",
};
const SIZE = 400;
const RADIUS = 124;
const LABEL_RADIUS = 153;
const ANGLE_STEP = (Math.PI * 2) / AXIS_KEYS.length;

export type CoverageDatum = {
  key: (typeof AXIS_KEYS)[number];
  label: string;
  count: number;
};

export function keywordCoverageSeries(counts?: SearchCounts): CoverageDatum[] {
  return AXIS_KEYS.map((key) => ({
    key,
    label: LABELS[key],
    count: counts?.[key] ?? 0,
  }));
}

function pointAt(angle: number, radius: number) {
  return {
    x: Math.sin(angle) * radius,
    y: -Math.cos(angle) * radius,
  };
}

export function KeywordCoverageRadar({
  counts,
  ready,
}: {
  counts?: SearchCounts;
  ready: boolean;
}) {
  const data = keywordCoverageSeries(ready ? counts : undefined);
  const maxCount = Math.max(1, ...data.map((datum) => datum.count));
  const radiusScale = scaleLinear().domain([0, maxCount]).range([0, RADIUS]);
  const radialLine = lineRadial<number>()
    .angle((_, index) => index * ANGLE_STEP)
    .radius((value) => radiusScale(value))
    .curve(curveLinearClosed);
  const coveragePath = radialLine(data.map((datum) => datum.count)) ?? undefined;
  const gridLevels = [0.25, 0.5, 0.75, 1];

  return (
    <figure className="flex min-h-[22rem] items-center justify-center overflow-hidden rounded-lg p-3 xl:min-h-0 xl:flex-1">
      <svg
        viewBox={`${-SIZE / 2} -180 ${SIZE} 360`}
        className="block h-auto max-h-full w-full max-w-md"
        role="img"
        aria-label="Keyword coverage across agencies, plans, goals, objectives, and measures"
      >
        {gridLevels.map((level) => (
          <path
            key={level}
            d={radialLine(AXIS_KEYS.map(() => maxCount * level)) ?? undefined}
            fill="none"
            stroke="hsl(var(--muted-foreground) / 0.28)"
            strokeWidth="1"
          />
        ))}

        {data.map((datum, index) => {
          const angle = index * ANGLE_STEP;
          const end = pointAt(angle, RADIUS);
          return (
            <line
              key={datum.key}
              x1="0"
              y1="0"
              x2={end.x}
              y2={end.y}
              stroke="hsl(var(--muted-foreground) / 0.28)"
              strokeWidth="1"
            />
          );
        })}

        {ready && coveragePath ? (
          <path
            d={coveragePath}
            fill={GOLD}
            fillOpacity="0.3"
            stroke={GOLD}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : null}

        {ready
          ? data.map((datum, index) => {
              const angle = index * ANGLE_STEP;
              const point = pointAt(angle, radiusScale(datum.count));
              return (
                <circle
                  key={datum.key}
                  cx={point.x}
                  cy={point.y}
                  r="4"
                  fill={GOLD}
                  stroke="hsl(var(--background))"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                >
                  <title>{datum.label}: {datum.count.toLocaleString()}</title>
                </circle>
              );
            })
          : null}

        {data.map((datum, index) => {
          const angle = index * ANGLE_STEP;
          const label = pointAt(angle, LABEL_RADIUS);
          const anchor = label.x > 16 ? "start" : label.x < -16 ? "end" : "middle";
          const count = ready ? datum.count.toLocaleString() : "–";
          return (
            <text
              key={datum.key}
              x={label.x}
              y={label.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-foreground font-cond text-[13px] font-semibold"
            >
              <tspan x={label.x}>{datum.label}</tspan>
              <tspan
                x={label.x}
                dy="18"
                className="fill-muted-foreground font-sans text-[13px] font-medium tabular-nums"
              >
                {count}
              </tspan>
            </text>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        Each axis shows the matching record count for that part of the strategy corpus.
      </figcaption>
    </figure>
  );
}
