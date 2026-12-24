import type { Measure } from "@/api/client";


// When a plan calls its indicator records either "Measure(s)" or exactly
// "Performance Measure(s)", the profile adopts the shorter measure noun.
export function measuresAreCalledMeasures(measures: Measure[]): boolean {
  if (measures.length === 0) return false;

  const measureLabel = /^(?:performance\s+)?measures?:?$/i;
  const called = measures.filter((measure) =>
    [measure.agency_label, measure.source_heading].some((label) =>
      measureLabel.test(label?.trim() ?? "")
    )
  );
  return called.length > measures.length / 2;
}
