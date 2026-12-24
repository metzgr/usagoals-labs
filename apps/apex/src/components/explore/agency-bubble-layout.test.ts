import { describe, expect, it } from "vitest";

import type { SearchAgencyBreakdown } from "@/api/client";
import {
  agencyTooltipCategories,
  layoutAgencyBubbleGroups,
} from "./agency-bubble-layout";

function agency(
  agency_id: number,
  element_count: number,
  is_cfo_act_agency: boolean,
): SearchAgencyBreakdown {
  return {
    agency_id,
    agency_name: `Agency ${agency_id}`,
    agency_abbreviation: `A${agency_id}`,
    is_cfo_act_agency,
    element_count,
    plan_count: 0,
    goal_count: 0,
    objective_count: 0,
    measure_count: 0,
    question_count: 0,
  };
}

describe("layoutAgencyBubbleGroups", () => {
  it("shows every tooltip category for All and only the active category otherwise", () => {
    expect(agencyTooltipCategories().map((category) => category.label)).toEqual([
      "Plans",
      "Goals",
      "Objectives",
      "Measures",
      "Questions",
    ]);
    expect(agencyTooltipCategories("objective").map((category) => category.label)).toEqual([
      "Objectives",
    ]);
    expect(agencyTooltipCategories("question").map((category) => category.label)).toEqual([
      "Questions",
    ]);
  });

  it("uses one active-category denominator across CFO and non-CFO panels", () => {
    const layout = layoutAgencyBubbleGroups(
      [agency(1, 16, true), agency(2, 4, true)],
      [agency(3, 16, false), agency(4, 4, false)],
      460,
      320,
    );

    expect(layout.cfo[0].radius).toBeCloseTo(layout.nonCfo[0].radius, 8);
    expect(layout.cfo[1].radius).toBeCloseTo(layout.nonCfo[1].radius, 8);
    expect((layout.cfo[0].radius / layout.cfo[1].radius) ** 2).toBeCloseTo(4, 8);
    expect(layout.ringRadius).toBeCloseTo(320 / 2 - 16, 8);
  });

  it("quantizes ownership share to one decimal before sizing circles", () => {
    const layout = layoutAgencyBubbleGroups(
      [agency(1, 1_000, true)],
      [agency(2, 999, false), agency(3, 8_001, false)],
      460,
      380,
    );

    expect(layout.cfo[0].radius).toBeCloseTo(layout.nonCfo[1].radius, 8);
  });

  it("keeps the smaller group clustered inside the shared ring", () => {
    const width = 460;
    const height = 380;
    const layout = layoutAgencyBubbleGroups(
      [agency(1, 40, true), agency(2, 10, true)],
      [agency(3, 20, false), agency(4, 10, false), agency(5, 10, false), agency(6, 10, false)],
      width,
      height,
    );
    const outerInset = (bubbles: typeof layout.cfo) =>
      layout.ringRadius - Math.max(
        ...bubbles.map(
          (bubble) => Math.hypot(bubble.x - width / 2, bubble.y - height / 2) + bubble.radius,
        ),
      );

    expect(outerInset(layout.cfo)).toBeGreaterThan(6);
    expect(outerInset(layout.nonCfo)).toBeGreaterThan(6);
  });
});
