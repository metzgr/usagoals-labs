import { describe, expect, it } from "vitest";

import type { Measure } from "@/api/client";
import { measuresAreCalledMeasures } from "./plan-jargon";


function measure(fields: Partial<Measure>): Measure {
  return { id: 1, name: "Metric", ...fields };
}


describe("measuresAreCalledMeasures", () => {
  it("recognizes the exact Performance Measure wording in agency labels", () => {
    expect(
      measuresAreCalledMeasures([
        measure({ agency_label: "Performance Measure" }),
        measure({ agency_label: "Performance Measure" }),
        measure({ agency_label: "Indicator" }),
      ])
    ).toBe(true);
  });

  it("recognizes singular and plural performance-measure source headings", () => {
    expect(measuresAreCalledMeasures([measure({ source_heading: "Performance Measure" })])).toBe(
      true
    );
    expect(measuresAreCalledMeasures([measure({ source_heading: "Performance Measures:" })])).toBe(
      true
    );
  });

  it("does not treat longer prose headings as measure jargon", () => {
    expect(
      measuresAreCalledMeasures([
        measure({ source_heading: "Performance Measure Description" }),
        measure({ agency_label: "Annual Performance Measure" }),
      ])
    ).toBe(false);
  });
});
