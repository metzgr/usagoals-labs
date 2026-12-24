import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";

import { countryFeatures, type CountryFeature, type LocatedMention } from "./geo-locate";

// Same pattern as StakeholderArcDiagram: the drawing fills whatever box the
// card gives it, re-fitting on resize.
function useElementSize() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

// Circles wear the stakeholder gold pair: translucent arc-gold fills so
// overlaps compound, node-gold rings to separate neighbors.
const CIRCLE_FILL = "#c9ae62";
const CIRCLE_STROKE = "#8a6d1f";
const MIN_RADIUS = 3;
const LABEL_MIN_RADIUS = 12;

interface TooltipState {
  x: number;
  y: number;
  name: string;
  count: number;
}

export function GeographyMap({
  mentions,
  onSelect,
}: {
  mentions: LocatedMention[];
  unmappedNames: string[];
  unmappedMentionCount: number;
  onSelect: (name: string) => void;
}) {
  const { ref, width } = useElementSize();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  // Scroll/pinch to zoom, drag to pan. Circle radii relax by sqrt(k) so
  // clustered dots (DC vs Austin vs Oregon) separate as you zoom in, while
  // labels stay screen-constant.
  const [transform, setTransform] = useState<{ k: number; x: number; y: number }>({
    k: 1,
    x: 0,
    y: 0,
  });

  // NaturalEarth1's sphere is roughly twice as wide as tall.
  const height = Math.max(1, Math.round(width * 0.52));

  const projection = useMemo(() => {
    if (width === 0) return null;
    return d3.geoNaturalEarth1().fitSize([width, height], { type: "Sphere" });
  }, [width, height]);

  const landPath = useMemo(
    () => (projection ? d3.geoPath(projection) : null),
    [projection]
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || width === 0) return;
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 12])
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .on("zoom", (event) => {
        const { k, x, y } = event.transform;
        setTransform({ k, x, y });
        setTooltip(null);
      });
    const selection = d3.select(svg);
    selection.call(zoom);
    return () => {
      selection.on(".zoom", null);
    };
  }, [width, height]);

  // Largest circles first so small ones render on top and stay hoverable.
  const placed = useMemo(() => {
    if (!projection) return [];
    const maxCount = d3.max(mentions, (mention) => mention.count) ?? 1;
    const radius = d3
      .scaleSqrt()
      .domain([0, maxCount])
      .range([0, Math.max(14, width / 22)]);
    return mentions
      .map((mention) => {
        const point = projection(mention.coordinates);
        if (!point) return null;
        return {
          ...mention,
          x: point[0],
          y: point[1],
          r: Math.max(MIN_RADIUS, radius(mention.count)),
        };
      })
      .filter((mention): mention is NonNullable<typeof mention> => Boolean(mention))
      .sort((a, b) => b.r - a.r);
  }, [mentions, projection, width]);

  return (
    <div className="flex flex-col">
      <div ref={ref} className="relative min-h-44 w-full">
        {projection && landPath ? (
          <svg
            ref={svgRef}
            width={width}
            height={height}
            className="cursor-grab active:cursor-grabbing"
            role="img"
            aria-label={`Geography mentions: ${mentions
              .slice(0, 8)
              .map((mention) => `${mention.name} ${mention.count}`)
              .join(", ")}`}
            onMouseLeave={() => setTooltip(null)}
          >
            <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
            {countryFeatures.map((feature: CountryFeature, index: number) => (
              <path
                key={feature.id ?? index}
                d={landPath(feature) ?? undefined}
                fill="hsl(var(--border))"
                stroke="hsl(var(--background))"
                strokeWidth={0.5 / transform.k}
              />
            ))}
            {placed.map((mention) => {
              const zoomedRadius = mention.r / Math.sqrt(transform.k);
              return (
                <circle
                  key={mention.name}
                  cx={mention.x}
                  cy={mention.y}
                  r={zoomedRadius}
                  fill={CIRCLE_FILL}
                  fillOpacity={0.55}
                  stroke={CIRCLE_STROKE}
                  strokeWidth={1 / transform.k}
                  className="cursor-pointer outline-none focus-visible:stroke-foreground"
                  role="button"
                  tabIndex={0}
                  aria-label={`Filter by geography ${mention.name}`}
                  onClick={() => onSelect(mention.name)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(mention.name);
                    }
                  }}
                  onMouseEnter={() =>
                    setTooltip({
                      x: mention.x * transform.k + transform.x,
                      y:
                        (mention.y - zoomedRadius) * transform.k +
                        transform.y,
                      name: mention.name,
                      count: mention.count,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                />
              );
            })}
            {placed
              .filter(
                (mention) =>
                  (mention.r / Math.sqrt(transform.k)) * transform.k >=
                  LABEL_MIN_RADIUS
              )
              .map((mention) => (
                <text
                  key={`label-${mention.name}`}
                  x={mention.x}
                  y={mention.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={11 / transform.k}
                  fontWeight={600}
                  fill="hsl(var(--foreground))"
                  pointerEvents="none"
                >
                  {mention.count.toLocaleString()}
                </text>
              ))}
            </g>
          </svg>
        ) : null}
        {tooltip ? (
          <div
            className="pointer-events-none absolute z-10 max-w-56 rounded-md bg-foreground px-3 py-2 text-xs text-background shadow-lg"
            style={{
              left: Math.max(8, Math.min(tooltip.x - 80, width - 168)),
              top: Math.max(4, tooltip.y - 56),
            }}
          >
            <p className="font-medium">{tooltip.name}</p>
            <p className="text-background/70">
              {tooltip.count.toLocaleString()} win
              {tooltip.count === 1 ? "" : "s"}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
