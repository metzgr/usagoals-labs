import { describe, expect, it } from "vitest";

import { keywordCoverageSeries } from "@/components/search/KeywordCoverageRadar";

describe("keywordCoverageSeries", () => {
  it("uses the same raw counts displayed in the stat cards", () => {
    const series = keywordCoverageSeries({
      agencies: 3,
      plans: 4,
      goals: 9,
      objectives: 6,
      measures: 2,
      excerpts: 20,
    });

    expect(series.map((datum) => datum.key)).toEqual([
      "agencies",
      "plans",
      "goals",
      "objectives",
      "measures",
    ]);
    expect(series.map((datum) => datum.count)).toEqual([3, 4, 9, 6, 2]);
  });

  it("uses zeroes when no counts are ready", () => {
    const series = keywordCoverageSeries();

    expect(series.every((datum) => datum.count === 0)).toBe(true);
  });
});
