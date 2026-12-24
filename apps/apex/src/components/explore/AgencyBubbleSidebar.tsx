import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
// Register interrupt() and transition() on selections even when Explore loads first.
import "d3-transition";

import type { SearchAgencyBreakdown, SearchCatalogGroupType } from "@/api/client";
import {
  agencyTooltipCategories,
  layoutAgencyBubbleGroups,
  type PositionedAgencyBubble,
} from "./agency-bubble-layout";

const CHART_WIDTH = 460;
const CHART_HEIGHT = 380;
const BUBBLE_ENTRANCE_DURATION = 420;
const TOOLTIP_BAR_COLOR = "#c9ae62";
const EMPTY_AGENCIES: SearchAgencyBreakdown[] = [];
const BUBBLE_MOTION_CSS = `
  .agency-bubble-node {
    transition: transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
    cursor: pointer;
    will-change: transform;
  }

  .agency-bubble-body {
    transform-box: fill-box;
    transform-origin: center;
    will-change: transform;
  }

  .agency-bubble-ring {
    transition: r 360ms cubic-bezier(0.2, 0, 0, 1);
  }

  .agency-bubble-disc {
    transition: fill 160ms ease-out, stroke 160ms ease-out;
  }

  .agency-bubble-node:focus {
    outline: none;
  }

  .agency-bubble-node:focus-visible .agency-bubble-disc {
    stroke: #09090b;
    stroke-width: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .agency-bubble-node,
    .agency-bubble-ring,
    .agency-bubble-disc {
      transition: none;
    }

  }
`;

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && "matchMedia" in window
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || !("matchMedia" in window)) return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  return prefersReducedMotion;
}

function agencyLabel(agency: SearchAgencyBreakdown): string {
  if (agency.agency_abbreviation) return agency.agency_abbreviation;
  return agency.agency_name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 6)
    .toUpperCase();
}

interface AgencyTooltipState {
  agency: PositionedAgencyBubble;
  x: number;
  y: number;
  above: boolean;
}

function BubblePanel({
  title,
  bubbles,
  loading,
  highlightedAgencyId,
  totalItems,
  ringRadius,
  animationKey,
  activeCategory,
  onSelectAgency,
}: {
  title: string;
  bubbles: PositionedAgencyBubble[];
  loading: boolean;
  highlightedAgencyId?: number;
  totalItems: number;
  ringRadius: number;
  animationKey: string;
  activeCategory?: SearchCatalogGroupType;
  onSelectAgency: (agencyId: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<AgencyTooltipState | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const previousAnimationKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setTooltip(null);
  }, [animationKey, loading]);

  useLayoutEffect(() => {
    if (loading || !svgRef.current) return;
    if (bubbles.length === 0) return;
    if (previousAnimationKeyRef.current === animationKey) return;
    previousAnimationKeyRef.current = animationKey;
    if (prefersReducedMotion) return;

    const svg = d3.select(svgRef.current);
    const bodies = svg.selectAll<SVGGElement, unknown>(".agency-bubble-body");

    bodies
      .interrupt()
      .style("transform", "scale(0)")
      .transition()
      .duration(BUBBLE_ENTRANCE_DURATION)
      .ease(d3.easeCubicOut)
      .delay((_datum, index) => Math.min(index * 1.5, 18))
      .style("transform", "scale(1)");

    return () => {
      bodies.interrupt();
    };
  }, [animationKey, bubbles.length, loading, prefersReducedMotion]);

  const showTooltip = (
    agency: PositionedAgencyBubble,
    x: number,
    y: number,
  ) => {
    setTooltip({
      agency,
      x,
      y,
      above: y > window.innerHeight * 0.58,
    });
  };

  const tooltipCounts = tooltip
    ? agencyTooltipCategories(activeCategory).map((category) => ({
        label: category.label,
        count: tooltip.agency[category.field],
      }))
    : [];
  const tooltipMax = Math.max(1, ...tooltipCounts.map((category) => category.count));

  return (
    <section
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-muted/60"
      aria-busy={loading}
    >
      <h3 className="pointer-events-none absolute left-4 top-4 z-10 inline-flex h-5 items-center rounded-full border border-taupe-400/50 bg-transparent px-2 py-0 text-xs font-medium leading-5 text-foreground">
        {title}
      </h3>
      <div className="absolute inset-0 p-0.5">
        <svg
          ref={svgRef}
          className="block h-full w-full"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          role="img"
          aria-label={`Agencies involved, ${title}; circle size represents share of matching items owned`}
        >
          <style>{BUBBLE_MOTION_CSS}</style>
          <circle
            className="agency-bubble-ring"
            cx={CHART_WIDTH / 2}
            cy={CHART_HEIGHT / 2}
            r={ringRadius}
            fill="none"
            stroke="rgba(171, 160, 156, 0.5)"
            strokeWidth="1"
          />
          {bubbles.map((bubble) => {
            const emphasized = bubble.agency_id === highlightedAgencyId;
            const label = agencyLabel(bubble);
            const showLabel = bubble.radius >= 27;
            const share = totalItems > 0 ? (bubble.element_count / totalItems) * 100 : 0;
            const formattedShare = `${Math.round(share)}%`;
            return (
              <g
                key={bubble.agency_id}
                className="agency-bubble-node"
                style={{ transform: `translate(${bubble.x}px, ${bubble.y}px)` }}
                role="button"
                tabIndex={0}
                aria-label={`Filter catalog by ${bubble.agency_name}`}
                data-agency-id={bubble.agency_id}
                onClick={() => {
                  setTooltip(null);
                  onSelectAgency(bubble.agency_id);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  setTooltip(null);
                  onSelectAgency(bubble.agency_id);
                }}
                onMouseEnter={(event) => {
                  showTooltip(bubble, event.clientX, event.clientY);
                }}
                onMouseMove={(event) => {
                  showTooltip(bubble, event.clientX, event.clientY);
                }}
                onMouseLeave={() => setTooltip(null)}
                onFocus={(event) => {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  showTooltip(
                    bubble,
                    bounds.left + bounds.width / 2,
                    bounds.top + bounds.height / 2,
                  );
                }}
                onBlur={() => setTooltip(null)}
              >
                <g className="agency-bubble-body">
                    <circle
                      className="agency-bubble-disc"
                      r={bubble.radius}
                      fill={emphasized ? "#09090b" : "#ffffff"}
                      stroke={emphasized ? "#09090b" : "#aba09c"}
                      strokeWidth="1"
                    />
                    {showLabel ? (
                      <g
                        className="agency-bubble-label pointer-events-none select-none"
                      >
                        <text
                          y="-2"
                          textAnchor="middle"
                          className="fill-foreground font-cond font-semibold"
                          style={{
                            fill: emphasized ? "#ffffff" : "#09090b",
                            fontSize: `${Math.min(13, Math.max(9, bubble.radius / 3.2))}px`,
                          }}
                        >
                          {label}
                        </text>
                        <text
                          y="12"
                          textAnchor="middle"
                          style={{
                            fill: emphasized ? "#ffffff" : "#09090b",
                            fontSize: "10px",
                            fontWeight: 500,
                            opacity: 0.72,
                          }}
                        >
                          {formattedShare}
                        </text>
                      </g>
                    ) : null}
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      {tooltip ? (
        <div
          className="pointer-events-none fixed z-50 w-64 rounded border border-muted bg-foreground p-3 pb-4 text-xs text-background shadow-xl"
          style={{
            left: Math.max(8, Math.min(tooltip.x + 12, window.innerWidth - 264)),
            top: tooltip.above ? tooltip.y - 12 : tooltip.y + 12,
            transform: tooltip.above ? "translateY(-100%)" : undefined,
          }}
          role="tooltip"
          data-agency-tooltip
        >
          <p className="text-[13px] leading-[18px] text-background/80">
            <strong className="font-semibold text-background">
              {tooltip.agency.agency_name}
            </strong>{" "}
            owns{" "}
            <strong className="font-semibold tabular-nums text-background">
              {tooltip.agency.element_count.toLocaleString()}
            </strong>{" "}
            {tooltip.agency.element_count === 1 ? "item" : "items"} meeting your criteria
          </p>
          <div className="mt-3 space-y-2.5 border-t border-background/15 pt-3">
            {tooltipCounts.map((category) => (
              <div
                key={category.label}
                data-tooltip-category={category.label.toLowerCase()}
                data-tooltip-count={category.count}
              >
                <div className="mb-[6px] flex items-center justify-between gap-3">
                  <span className="text-xs font-medium leading-4 text-background">
                    {category.label}
                  </span>
                  <span className="shrink-0 text-right text-[11px] tabular-nums text-background/70">
                    {category.count.toLocaleString()}
                  </span>
                </div>
                <span className="block h-1 overflow-hidden bg-background/20">
                  <span
                    className="block h-full"
                    style={{
                      width: `${(category.count / tooltipMax) * 100}%`,
                      backgroundColor: TOOLTIP_BAR_COLOR,
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function AgencyBubbleSidebar({
  agencies,
  loading,
  animationKey,
  activeCategory,
  onSelectAgency,
}: {
  agencies?: SearchAgencyBreakdown[];
  loading: boolean;
  animationKey: string;
  activeCategory?: SearchCatalogGroupType;
  onSelectAgency: (agencyId: number) => void;
}) {
  const lastAgenciesRef = useRef(EMPTY_AGENCIES);
  if (agencies) lastAgenciesRef.current = agencies;
  const agencyRows = agencies ?? lastAgenciesRef.current;
  const { cfo, nonCfo, ringRadius } = useMemo(() => {
    const cfoAgencies = agencyRows.filter((agency) => agency.is_cfo_act_agency);
    const nonCfoAgencies = agencyRows.filter((agency) => !agency.is_cfo_act_agency);
    return layoutAgencyBubbleGroups(
      cfoAgencies,
      nonCfoAgencies,
      CHART_WIDTH,
      CHART_HEIGHT,
    );
  }, [agencyRows]);
  const categoryTotalItems = agencyRows.reduce(
    (total, agency) => total + agency.element_count,
    0,
  );
  const highlightedAgencyId = agencyRows.reduce<SearchAgencyBreakdown | null>(
    (largest, agency) => {
      if (!largest) return agency;
      if (agency.element_count !== largest.element_count) {
        return agency.element_count > largest.element_count ? agency : largest;
      }
      return agency.agency_id < largest.agency_id ? agency : largest;
    },
    null,
  )?.agency_id;

  return (
    <aside className="hidden border-l bg-background xl:block" aria-label="Agency involvement">
      <div className="sticky top-0 flex h-[calc(100vh-1.5rem)] flex-col gap-4 p-4">
        <h2 className="shrink-0 font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground">
          Agencies involved
        </h2>
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <BubblePanel
            title="CFO Act"
            bubbles={cfo}
            loading={loading}
            highlightedAgencyId={highlightedAgencyId}
            totalItems={categoryTotalItems}
            ringRadius={ringRadius}
            animationKey={animationKey}
            activeCategory={activeCategory}
            onSelectAgency={onSelectAgency}
          />
          <BubblePanel
            title="Non-CFO Act"
            bubbles={nonCfo}
            loading={loading}
            highlightedAgencyId={highlightedAgencyId}
            totalItems={categoryTotalItems}
            ringRadius={ringRadius}
            animationKey={animationKey}
            activeCategory={activeCategory}
            onSelectAgency={onSelectAgency}
          />
        </div>
      </div>
    </aside>
  );
}
