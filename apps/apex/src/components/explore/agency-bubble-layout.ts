import * as d3 from "d3";

import type { SearchAgencyBreakdown, SearchCatalogGroupType } from "@/api/client";

export const AGENCY_TOOLTIP_CATEGORIES = [
  { kind: "plan", label: "Plans", field: "plan_count" },
  { kind: "goal", label: "Goals", field: "goal_count" },
  { kind: "objective", label: "Objectives", field: "objective_count" },
  { kind: "measure", label: "Measures", field: "measure_count" },
  { kind: "question", label: "Questions", field: "question_count" },
] as const;

export function agencyTooltipCategories(activeCategory?: SearchCatalogGroupType) {
  return activeCategory
    ? AGENCY_TOOLTIP_CATEGORIES.filter((category) => category.kind === activeCategory)
    : AGENCY_TOOLTIP_CATEGORIES;
}

export interface PositionedAgencyBubble extends SearchAgencyBreakdown {
  x: number;
  y: number;
  radius: number;
}

interface PackedCircle extends d3.SimulationNodeDatum {
  agency: SearchAgencyBreakdown;
  x: number;
  y: number;
  r: number;
  visibleRadius: number;
}

interface PackedGroup {
  circles: PackedCircle[];
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  enclosingRadius: number;
}

const RAW_HALF_GAP = 0.018;
const RING_PADDING = 6;
const CARD_EDGE_INSET = 16;

function packGroup(
  agencies: SearchAgencyBreakdown[],
  categoryTotal: number,
): PackedGroup {
  const circles = agencies
    .map((agency) => {
      const percentageAtOneDecimal = categoryTotal > 0
        ? Math.round((agency.element_count / categoryTotal) * 1_000) / 10
        : 0;
      const visibleRadius = Math.sqrt(percentageAtOneDecimal / 100);
      return {
        agency,
        r: visibleRadius + RAW_HALF_GAP,
        visibleRadius,
        x: 0,
        y: 0,
      };
    })
    .sort(
      (left, right) =>
        right.agency.element_count - left.agency.element_count ||
        left.agency.agency_name.localeCompare(right.agency.agency_name),
    );

  d3.packSiblings(circles);
  if (circles.length === 0) {
    return {
      circles,
      width: 0,
      height: 0,
      centerX: 0,
      centerY: 0,
      enclosingRadius: 0,
    };
  }

  const enclosure = d3.packEnclose(circles);
  return {
    circles,
    width: enclosure.r * 2,
    height: enclosure.r * 2,
    centerX: enclosure.x,
    centerY: enclosure.y,
    enclosingRadius: enclosure.r,
  };
}

/**
 * Pack two agency groups using one radius multiplier and one denominator for
 * the active catalog category. Percentages across both panels therefore total
 * 100%, and equal ownership shares produce equal circles.
 */
export function layoutAgencyBubbleGroups(
  cfoAgencies: SearchAgencyBreakdown[],
  nonCfoAgencies: SearchAgencyBreakdown[],
  width: number,
  height: number,
): {
  cfo: PositionedAgencyBubble[];
  nonCfo: PositionedAgencyBubble[];
  ringRadius: number;
} {
  const categoryTotal = [...cfoAgencies, ...nonCfoAgencies].reduce(
    (total, agency) => total + agency.element_count,
    0,
  );
  const cfo = packGroup(cfoAgencies, categoryTotal);
  const nonCfo = packGroup(nonCfoAgencies, categoryTotal);
  const widest = Math.max(cfo.width, nonCfo.width, 1);
  const tallest = Math.max(cfo.height, nonCfo.height, 1);
  const ringRadius = Math.min(width, height) / 2 - CARD_EDGE_INSET;
  const innerDiameter = (ringRadius - RING_PADDING) * 2;
  const scale = Math.min(
    innerDiameter / widest,
    innerDiameter / tallest,
  );

  const position = (group: PackedGroup): PositionedAgencyBubble[] =>
    group.circles.map((circle) => ({
      ...circle.agency,
      x: width / 2 + (circle.x - group.centerX) * scale,
      y: height / 2 + (circle.y - group.centerY) * scale,
      radius: circle.visibleRadius * scale,
    }));

  return {
    cfo: position(cfo),
    nonCfo: position(nonCfo),
    ringRadius,
  };
}
