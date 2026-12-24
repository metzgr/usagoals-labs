import { describe, expect, it } from "vitest";

import type {
  MeasurePoint,
  MeasurePointKind,
  NormalizedMeasure,
} from "@/lib/measure-analytics";
import { buildMeasureListRows } from "./TrajectoriesSection";

function point(kind: MeasurePointKind, raw: string, year: number): MeasurePoint {
  return {
    kind,
    value: { raw, numeric: Number(raw.replace(/[%,$]/g, "")), unit: "percent" },
    period: {
      raw: String(year),
      year,
      endYear: year,
      periodType: "fiscal_year",
      label: `FY ${year}`,
    },
  };
}

function entry(points: MeasurePoint[]): NormalizedMeasure {
  return {
    measure: { id: 1, name: "Example measure" },
    points,
    numericPoints: points,
    tier: "trajectory",
    kind: "metric",
    kindSource: "explicit",
    yearRange: {
      min: points[0].period!.year!,
      max: points[points.length - 1].period!.year!,
    },
  };
}

describe("buildMeasureListRows", () => {
  it("keeps a target-only sequence out of the Start column", () => {
    const targets = [
      point("target", "50.0%", 2026),
      point("target", "51.0%", 2027),
      point("target", "52.0%", 2028),
      point("target", "53.0%", 2029),
      point("target", "54.0%", 2030),
    ];

    expect(buildMeasureListRows([entry(targets)])[0]).toMatchObject({
      start: undefined,
      firstTarget: "50.0%",
      finalTarget: "54.0%",
      targetCount: 5,
      period: "FY 2026–FY 2030",
    });
  });

  it("uses the first recorded result as Start before numbered targets", () => {
    const points = [
      point("actual", "107,000", 2021),
      point("baseline", "79,384", 2024),
      point("target", "71,630", 2026),
      point("target", "60,000", 2029),
    ];

    expect(buildMeasureListRows([entry(points)])[0]).toMatchObject({
      start: "107,000",
      firstTarget: "71,630",
      finalTarget: "60,000",
      targetCount: 2,
      period: "FY 2021–FY 2029",
    });
  });
});
