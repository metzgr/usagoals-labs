import { describe, expect, it } from "vitest";

import {
  A11_PART_6_FILTER_PLACEHOLDER,
  A11_PART_6_TERM_OPTIONS,
  parseA11Part6Term,
} from "@/lib/a11-goal-terms";

describe("A-11 Part 6 term mapping", () => {
  it("maps the exact filter labels to their stored goal kinds", () => {
    expect(A11_PART_6_FILTER_PLACEHOLDER).toBe("Filter by A-11 Part 6 term");
    expect(A11_PART_6_TERM_OPTIONS).toEqual([
      { key: "strategic_goal", label: "Strategic Goal" },
      { key: "agency_priority_goal", label: "Agency Priority Goal" },
      { key: "cross_agency_priority_goal", label: "Cross-Agency Priority Goal" },
    ]);
  });

  it("accepts only supported stored values", () => {
    expect(parseA11Part6Term("agency_priority_goal")).toBe("agency_priority_goal");
    expect(parseA11Part6Term("category")).toBeUndefined();
    expect(parseA11Part6Term(null)).toBeUndefined();
  });
});
