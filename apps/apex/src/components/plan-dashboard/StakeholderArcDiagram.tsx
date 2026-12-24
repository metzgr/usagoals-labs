import { useLayoutEffect, useMemo, useRef, useState } from "react";

import type { StakeholderNetwork } from "@/lib/stakeholder-network";
import { cn } from "@/lib/utils";

// Keep the outer nodes AND their centered ~38px labels inside the card's
// 20px content inset: padding + half a truncated label.
const SIDE_PAD = 40;
// Just enough headroom for the tallest arc's stroke width.
const ARC_TOP_PAD = 2;
const NARROW_WIDTH = 420;
const NARROW_NODE_LIMIT = 15;
// Truncated labels run ~38px at 10px font; below that slot width they
// collide horizontally, so tilt them.
const ROTATE_BELOW_SLOT = 44;
// Hard truncation keeps the label band shallow — full names live in the
// tooltip and aria-label.
const LABEL_TRUNCATE = 5;
// Gold pair: dark for the org bubbles, light for the arcs. Arcs blend with
// `multiply` so crossings compound darker — the light-background analogue of
// a screen effect (screen itself would wash overlaps toward white here).
const NODE_COLOR = "#8a6d1f";
const ARC_COLOR = "#c9ae62";

function useElementSize() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      setSize({ width: rect?.width ?? 0, height: rect?.height ?? 0 });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

interface TooltipState {
  x: number;
  y: number;
  title: string;
  detail: string;
  metric?: { value: number; label: string };
  comparison?: { a: string; b: string; value: number; label: string };
  connections?: Array<{ key: string; label: string; count: number }>;
}

/**
 * Arc diagram of the plan's stakeholder network: dots are organizations
 * (sized by how many measures name them as nearest stakeholders), arcs
 * connect organizations that share measures (thickness = shared count).
 * Baseline position groups organizations by their primary goal — the
 * monochrome stand-in for categorical color.
 */
export function StakeholderArcDiagram({
  network,
  measureNoun,
  onSelectStakeholder,
}: {
  network: StakeholderNetwork;
  measureNoun: string;
  onSelectStakeholder?: (orgKey: string) => void;
}) {
  const { ref, width, height } = useElementSize();
  const [hovered, setHovered] = useState<string | null>(null); // node key or "a|b" link key
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const { nodes, links } = useMemo(() => {
    if (width >= NARROW_WIDTH || network.nodes.length <= NARROW_NODE_LIMIT) {
      return { nodes: network.nodes, links: network.links };
    }
    // Narrow panes: keep the most-involved orgs, preserving baseline order.
    const keep = new Set(
      [...network.nodes]
        .sort((a, b) => b.measureCount - a.measureCount || (a.key < b.key ? -1 : 1))
        .slice(0, NARROW_NODE_LIMIT)
        .map((node) => node.key)
    );
    return {
      nodes: network.nodes.filter((node) => keep.has(node.key)),
      links: network.links.filter((link) => keep.has(link.a) && keep.has(link.b)),
    };
  }, [network, width]);

  const layout = useMemo(() => {
    if (width === 0 || nodes.length === 0) return null;
    // Cumulative slots: unit gap within a goal cluster, wider between
    // clusters, normalized into the padded width.
    const positions = new Map<string, number>();
    let cursor = 0;
    nodes.forEach((node, index) => {
      if (index > 0) {
        const previous = nodes[index - 1];
        cursor += previous.primaryGoalId === node.primaryGoalId ? 1 : 1.6;
      }
      positions.set(node.key, cursor);
    });
    const span = Math.max(cursor, 1);
    const usable = Math.max(width - SIDE_PAD * 2, 40);
    const xFor = (key: string) => SIDE_PAD + ((positions.get(key) ?? 0) / span) * usable;
    const slotWidth = usable / Math.max(nodes.length - 1, 1);
    return { xFor, slotWidth };
  }, [nodes, width]);

  if (nodes.length === 0) return null;

  const rotateLabels = layout ? layout.slotWidth < ROTATE_BELOW_SLOT : false;
  // Geometry anchors to the bottom edge: labels sit with ~12px under their
  // glyphs whether horizontal or rotated —
  // rotated strings extend up-right from the anchor, not below it. Circles
  // keep a fixed clearance above the labels; arcs get everything above.
  const labelY = height - 20;
  const baselineY = Math.max(labelY - (rotateLabels ? 21 : 25), 48);
  // Arc heights follow a square-root curve: short spans stay near-semicircle
  // arches, and only the longest sweeps compress toward the panel top (the
  // widest arc peaks at the full available height).
  const maxRx = layout
    ? Math.max(
        ...links.map((link) => Math.abs(layout.xFor(link.b) - layout.xFor(link.a)) / 2),
        1
      )
    : 1;
  const maxRy = Math.max(baselineY - ARC_TOP_PAD, 24);
  const ryFor = (rx: number) => maxRy * Math.sqrt(rx / maxRx);
  const maxCount = Math.max(...nodes.map((node) => node.measureCount), 1);
  const maxWeight = Math.max(...links.map((link) => link.weight), 1);
  const nodeByKey = new Map(nodes.map((node) => [node.key, node]));
  const neighborKeys = new Set<string>();
  if (hovered && !hovered.includes("|")) {
    for (const link of links) {
      if (link.a === hovered) neighborKeys.add(link.b);
      if (link.b === hovered) neighborKeys.add(link.a);
    }
  }

  const linkOpacity = (link: { a: string; b: string; weight: number }) => {
    const base = 0.15 + 0.3 * (link.weight / maxWeight);
    if (!hovered) return base;
    if (hovered.includes("|")) return hovered === `${link.a}|${link.b}` ? 0.85 : 0.06;
    return link.a === hovered || link.b === hovered ? 0.85 : 0.06;
  };

  const nodeOpacity = (key: string) => {
    if (!hovered) return 1;
    if (hovered.includes("|")) {
      const [a, b] = hovered.split("|");
      return key === a || key === b ? 1 : 0.25;
    }
    return key === hovered || neighborKeys.has(key) ? 1 : 0.25;
  };

  const showTooltip = (
    event: React.MouseEvent,
    title: string,
    detail: string,
    options?: Pick<TooltipState, "metric" | "comparison" | "connections">
  ) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds) return;
    setTooltip({
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      title,
      detail,
      ...options,
    });
  };

  const nounFor = (count: number) => (count === 1 ? measureNoun : `${measureNoun}s`);

  return (
    <>
      {/* The svg is absolutely positioned so the wrapper's height comes from
          the panel's flex stretch (matching the stat column), not from the
          drawing — the diagram then fills whatever space it's given. */}
      <div ref={ref} className="relative mx-auto min-h-[196px] w-full max-w-[75rem] flex-1">
        {layout && height > 0 ? (
        <svg
          className="absolute inset-0"
          width="100%"
          height="100%"
          role="img"
          aria-label={`Organization ownership: ${nodes.length} organizations; arcs connect organizations that share ${measureNoun}s`}
          onMouseLeave={() => {
            setHovered(null);
            setTooltip(null);
          }}
        >
          {links.map((link) => {
            const x1 = layout.xFor(link.a);
            const x2 = layout.xFor(link.b);
            const rx = Math.abs(x2 - x1) / 2;
            const ry = ryFor(rx);
            const linkKey = `${link.a}|${link.b}`;
            const aNode = nodeByKey.get(link.a);
            const bNode = nodeByKey.get(link.b);
            const aLabel = aNode?.fullName ?? aNode?.label ?? link.a;
            const bLabel = bNode?.fullName ?? bNode?.label ?? link.b;
            return (
              <path
                key={linkKey}
                d={`M ${Math.min(x1, x2)} ${baselineY} A ${rx} ${ry} 0 0 1 ${Math.max(x1, x2)} ${baselineY}`}
                fill="none"
                stroke={ARC_COLOR}
                strokeWidth={1 + 2.5 * Math.sqrt(link.weight / maxWeight)}
                opacity={linkOpacity(link)}
                style={{ mixBlendMode: "multiply" }}
                onMouseEnter={(event) => {
                  setHovered(linkKey);
                  showTooltip(
                    event,
                    `${aLabel} + ${bLabel}`,
                    `${link.weight} shared ${nounFor(link.weight)}`,
                    {
                      comparison: {
                        a: aLabel,
                        b: bLabel,
                        value: link.weight,
                        label: nounFor(link.weight),
                      },
                    }
                  );
                }}
                onMouseLeave={() => {
                  setHovered(null);
                  setTooltip(null);
                }}
              />
            );
          })}
          {nodes.map((node) => {
            const x = layout.xFor(node.key);
            const r = 3 + 7 * Math.sqrt(node.measureCount / maxCount);
            const label =
              node.label.length > LABEL_TRUNCATE
                ? `${node.label.slice(0, LABEL_TRUNCATE)}…`
                : node.label;
            const detail = `Involved with ${node.measureCount} ${nounFor(node.measureCount)}`;
            const connections = links
              .filter((link) => link.a === node.key || link.b === node.key)
              .map((link) => {
                const otherKey = link.a === node.key ? link.b : link.a;
                return {
                  key: otherKey,
                  label:
                    nodeByKey.get(otherKey)?.fullName ??
                    nodeByKey.get(otherKey)?.label ??
                    otherKey,
                  count: link.weight,
                };
              })
              .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
            return (
              <g
                key={node.key}
                role={onSelectStakeholder ? "button" : undefined}
                tabIndex={onSelectStakeholder ? 0 : undefined}
                aria-label={`${node.fullName ?? node.label}: ${detail.toLowerCase()}`}
                className={cn(onSelectStakeholder && "cursor-pointer focus-visible:outline-none")}
                opacity={nodeOpacity(node.key)}
                onMouseEnter={(event) => {
                  setHovered(node.key);
                  showTooltip(event, node.fullName ?? node.label, detail, {
                    metric: { value: node.measureCount, label: nounFor(node.measureCount) },
                    connections,
                  });
                }}
                onMouseLeave={() => {
                  setHovered(null);
                  setTooltip(null);
                }}
                onClick={() => onSelectStakeholder?.(node.key)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectStakeholder?.(node.key);
                  }
                }}
              >
                <circle
                  cx={x}
                  cy={baselineY}
                  r={r}
                  fill={NODE_COLOR}
                  stroke="hsl(var(--background))"
                  strokeWidth={1.5}
                />
                {rotateLabels ? (
                  <text
                    x={x}
                    y={labelY}
                    fontSize={10}
                    fill="hsl(var(--muted-foreground))"
                    textAnchor="end"
                    transform={`rotate(-45 ${x} ${labelY})`}
                  >
                    {label}
                  </text>
                ) : (
                  <text
                    x={x}
                    y={labelY}
                    fontSize={10}
                    fill="hsl(var(--muted-foreground))"
                    textAnchor="middle"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        ) : null}
        {tooltip ? (
          <div
            className={cn(
              "pointer-events-none absolute z-30 w-[19rem] rounded border border-foreground/80 bg-foreground p-3 text-xs text-background shadow-xl",
              tooltip.connections && tooltip.connections.length > 0 && "pb-4"
            )}
            style={{
              left: Math.min(tooltip.x + 12, Math.max(width - 316, 8)),
              // Sit just below the x-axis labels while keeping the network
              // itself unobstructed.
              top: height - 10,
            }}
          >
            {tooltip.metric ? (
              <p className="text-[13px] leading-[18px] text-background/80">
                <strong className="font-semibold text-background">{tooltip.title}</strong> is involved in{" "}
                <strong className="font-semibold tabular-nums text-background">
                  {tooltip.metric.value}
                </strong>{" "}
                {tooltip.metric.label}
                {tooltip.connections && tooltip.connections.length > 0 ? (
                  <>
                    {", shared with "}
                    <strong className="font-semibold tabular-nums text-background">
                      {tooltip.connections.length}
                    </strong>{" "}
                    other {tooltip.connections.length === 1 ? "organization" : "organizations"}
                  </>
                ) : null}
              </p>
            ) : tooltip.comparison ? (
              <p className="text-[13px] leading-[18px] text-background/80">
                <strong className="font-semibold text-background">{tooltip.comparison.a}</strong> and{" "}
                <strong className="font-semibold text-background">{tooltip.comparison.b}</strong> share{" "}
                <strong className="font-semibold tabular-nums text-background">
                  {tooltip.comparison.value}
                </strong>{" "}
                {tooltip.comparison.label}
              </p>
            ) : (
              <div>
                <p className="text-sm font-semibold leading-snug text-background">{tooltip.title}</p>
                <p className="mt-1 text-background/70">{tooltip.detail}</p>
              </div>
            )}
            {tooltip.connections && tooltip.connections.length > 0 ? (
              <div className="mt-3 space-y-2.5 border-t border-background/15 pt-3">
                {tooltip.connections.map((connection) => {
                  const connectionMax = tooltip.connections?.[0]?.count ?? 1;
                  return (
                    <div key={connection.key}>
                      <div className="mb-[6px] flex items-center justify-between gap-3">
                        <span className="truncate text-xs font-medium leading-4 text-background">
                          {connection.label}
                        </span>
                        <span className="shrink-0 text-right text-[11px] tabular-nums text-background/70">
                          {connection.count}
                        </span>
                      </div>
                      <span className="block h-1 overflow-hidden bg-background/20">
                        <span
                          className="block h-full"
                          style={{
                            width: `${Math.max((connection.count / connectionMax) * 100, 8)}%`,
                            backgroundColor: ARC_COLOR,
                          }}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <footer className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
        {/* The caption doubles as the legend: the node dot and arc glyphs
            are drawn inline in the chart's own colors. */}
        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-5 text-foreground">
          <span>
            <strong className="font-semibold">
              {nodes.length === 1
                ? "1"
                : nodes.length < network.totalOrgs
                  ? `Top ${nodes.length}`
                  : nodes.length}
            </strong>{" "}
            {nodes.length === 1 ? "organization" : "organizations"} by
          </span>
          <span className="flex items-center gap-x-1">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
              <circle cx="5" cy="5" r="5" fill={NODE_COLOR} />
            </svg>
            <strong className="font-semibold">number of measures they own</strong>
          </span>
          {links.length > 0 ? (
            <>
              <span>and</span>
              <span className="flex items-center gap-x-1">
                <svg width="18" height="10" viewBox="0 0 18 10" aria-hidden="true" className="shrink-0">
                  <path d="M 1.5 9 A 7.5 7.5 0 0 1 16.5 9" fill="none" stroke={ARC_COLOR} strokeWidth="2" />
                </svg>
                <strong className="font-semibold">who they share ownership with</strong>
              </span>
            </>
          ) : null}
        </p>
      </footer>
    </>
  );
}
