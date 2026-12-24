import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";

export interface PopulationEntry {
  name: string;
  count: number;
}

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

interface TooltipState {
  x: number;
  y: number;
  name: string;
  count: number;
}

interface TreemapTile extends PopulationEntry {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Every population, one mosaic: white tiles sized by win-mention count on
 * the page-taupe gutters, the single largest inked like the bubble chart's
 * highlight. Labels render only where they fit; tooltips carry the rest.
 */
export function PopulationTreemap({
  entries,
  onSelect,
}: {
  entries: PopulationEntry[];
  onSelect: (name: string) => void;
}) {
  const { ref, width } = useElementSize();
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // Tiles are large, so the tooltip tracks the cursor instead of pinning
  // to the tile.
  const moveTooltip = (event: React.MouseEvent, tile: PopulationEntry) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return;
    setTooltip({
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      name: tile.name,
      count: tile.count,
    });
  };

  // Big canvas: enough area that even 1-count tiles stay visible.
  const height = Math.min(680, Math.max(360, Math.round(width * 0.55)));

  const tiles = useMemo<TreemapTile[]>(() => {
    if (width === 0 || entries.length === 0) return [];
    const root = d3
      .hierarchy<{ children: PopulationEntry[] } | PopulationEntry>({ children: entries })
      .sum((node) => ("count" in node ? Math.max(node.count, 1) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    d3.treemap<{ children: PopulationEntry[] } | PopulationEntry>()
      .size([width, height])
      .paddingInner(1)(root);
    return root.leaves().map((leaf) => {
      const datum = leaf.data as PopulationEntry;
      const bounds = leaf as unknown as { x0: number; y0: number; x1: number; y1: number };
      return { ...datum, x0: bounds.x0, y0: bounds.y0, x1: bounds.x1, y1: bounds.y1 };
    });
  }, [entries, width, height]);

  const maxCount = entries[0]?.count ?? 0;

  return (
    <div ref={ref} className="relative min-h-44 w-full">
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Population mentions: ${entries
            .slice(0, 8)
            .map((entry) => `${entry.name} ${entry.count}`)
            .join(", ")}`}
          onMouseLeave={() => setTooltip(null)}
        >
          {tiles.map((tile) => {
            const tileWidth = tile.x1 - tile.x0;
            const tileHeight = tile.y1 - tile.y0;
            const highlighted = tile.count === maxCount;
            const showName = tileWidth >= 56 && tileHeight >= 30;
            const showCount = showName && tileHeight >= 46;
            const label =
              tile.name.length > tileWidth / 6.5
                ? `${tile.name.slice(0, Math.max(3, Math.floor(tileWidth / 6.5) - 1))}…`
                : tile.name;
            return (
              <g
                key={tile.name}
                role="button"
                tabIndex={0}
                aria-label={`Filter by population ${tile.name}`}
                className="group cursor-pointer outline-none"
                onClick={() => onSelect(tile.name)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(tile.name);
                  }
                }}
                onMouseEnter={(event) => moveTooltip(event, tile)}
                onMouseMove={(event) => moveTooltip(event, tile)}
                onMouseLeave={() => setTooltip(null)}
              >
                <rect
                  x={tile.x0}
                  y={tile.y0}
                  width={tileWidth}
                  height={tileHeight}
                  rx={1}
                  fill={highlighted ? "#09090b" : undefined}
                  className={
                    highlighted
                      ? "group-focus-visible:stroke-background group-focus-visible:stroke-2"
                      : "fill-[#d2bd7d] transition-colors group-hover:fill-[#c9ae62] group-focus-visible:stroke-foreground group-focus-visible:stroke-2"
                  }
                />
                {showName ? (
                  <text
                    x={tile.x0 + 8}
                    y={tile.y0 + 18}
                    fontFamily="franklin-gothic-condensed, sans-serif"
                    fontSize={13}
                    fontWeight={600}
                    fill={highlighted ? "#ffffff" : "#1d1816"}
                    pointerEvents="none"
                  >
                    {label}
                  </text>
                ) : null}
                {showCount ? (
                  <text
                    x={tile.x0 + 8}
                    y={tile.y0 + 34}
                    fontSize={11}
                    fontWeight={500}
                    fill={highlighted ? "#ffffff" : "#1d1816"}
                    fillOpacity={0.75}
                    pointerEvents="none"
                  >
                    {tile.count.toLocaleString()}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      ) : null}
      {tooltip ? (
        <div
          className="pointer-events-none absolute z-10 max-w-56 rounded-md bg-foreground px-3 py-2 text-xs text-background shadow-lg"
          style={{
            left: Math.max(8, Math.min(tooltip.x + 14, width - 168)),
            top: Math.max(4, tooltip.y - 48),
          }}
        >
          <p className="font-medium">{tooltip.name}</p>
          <p className="text-background/70">
            {tooltip.count.toLocaleString()} win{tooltip.count === 1 ? "" : "s"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
