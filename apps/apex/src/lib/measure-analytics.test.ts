import { describe, expect, it } from "vitest";

import type { Goal, Measure } from "@/api/client";
import {
  buildPlanMeasureAnalytics,
  classifyMeasure,
  collectPlanMeasures,
  hasChartableMeasureTrend,
  measurePoints,
  parseMeasureValue,
  parsePeriodLabel,
  partitionForModules,
} from "./measure-analytics";

// Value/year strings below are verbatim rows from apex.db — the parsers are
// calibrated against what extraction actually produces.

describe("parseMeasureValue", () => {
  it("parses plain numbers, percents, and currency", () => {
    expect(parseMeasureValue("228")).toMatchObject({ numeric: 228, unit: "count" });
    expect(parseMeasureValue("50.0%")).toMatchObject({ numeric: 50, unit: "percent" });
    expect(parseMeasureValue("90 percent")).toMatchObject({ numeric: 90, unit: "percent" });
    expect(parseMeasureValue("$9,250")).toMatchObject({ numeric: 9250, unit: "currency" });
    expect(parseMeasureValue("107,000")).toMatchObject({ numeric: 107000, unit: "count" });
  });

  it("tolerates comparator and sign qualifiers", () => {
    expect(parseMeasureValue("<0.5%")?.numeric).toBe(0.5);
    expect(parseMeasureValue("+2")?.numeric).toBe(2);
  });

  it("folds magnitude words into the number", () => {
    expect(parseMeasureValue("23.5 million")).toMatchObject({
      raw: "23.5 million",
      numeric: 23_500_000,
      unit: "count",
    });
    expect(parseMeasureValue("$1.2 billion")?.numeric).toBe(1_200_000_000);
    expect(parseMeasureValue("450 thousand")?.numeric).toBe(450_000);
    // Non-magnitude words still stay qualitative.
    expect(parseMeasureValue("23.5 martians")?.numeric).toBeNull();
  });

  it("keeps the raw string verbatim", () => {
    expect(parseMeasureValue("  50.0% ")?.raw).toBe("50.0%");
    expect(parseMeasureValue("TBD")?.raw).toBe("TBD");
  });

  it("stays qualitative when a number does not dominate the string", () => {
    for (const raw of [
      "Baseline",
      "TBD",
      "N/A",
      "Level 3",
      "3/year",
      "within 2% of the spending plan",
      "<0.5% of budget authority",
      "Receive clean financial audit",
      "Designed and tested",
      "FY26: 75%; FY27: 85%; FY28-30: 90%",
      "FY26: 2; FY27: 3; FY28-30: 3/year",
      "Starting point: 48 percent (FY2025 baseline); 60 percent (FY2026 achieved)",
      "FY2025 4th Quarter Results: 42 percent; FY2026 Target: 55 percent",
    ]) {
      expect(parseMeasureValue(raw)?.numeric, raw).toBeNull();
    }
  });

  it("returns null only for empty input", () => {
    expect(parseMeasureValue("")).toBeNull();
    expect(parseMeasureValue("   ")).toBeNull();
    expect(parseMeasureValue(undefined)).toBeNull();
    expect(parseMeasureValue(null)).toBeNull();
  });

  it("uses the unit hint when the string carries no symbol", () => {
    expect(parseMeasureValue("54", "Percent")?.unit).toBe("percent");
    expect(parseMeasureValue("12", "Dollars (millions)")?.unit).toBe("currency");
  });
});

describe("parsePeriodLabel", () => {
  it("parses bare years, prefixed years, and compact forms", () => {
    expect(parsePeriodLabel("2021")).toMatchObject({ year: 2021, endYear: 2021 });
    expect(parsePeriodLabel("PY 2026")).toMatchObject({
      year: 2026,
      periodType: "program_year",
      label: "PY 2026",
    });
    expect(parsePeriodLabel("FY2027")).toMatchObject({ year: 2027, periodType: "fiscal_year" });
    expect(parsePeriodLabel("FY26")).toMatchObject({ year: 2026 });
  });

  it("parses ranges by start year and keeps the end year", () => {
    expect(parsePeriodLabel("FY26-FY30")).toMatchObject({
      year: 2026,
      endYear: 2030,
      periodType: "fiscal_year",
      label: "FY26-FY30",
    });
    expect(parsePeriodLabel("FY26-FY27")).toMatchObject({ year: 2026, endYear: 2027 });
  });

  it("lets the stored period_type win over the label prefix", () => {
    expect(parsePeriodLabel("2026", "program_year")).toMatchObject({
      periodType: "program_year",
      label: "PY 2026",
    });
    // Verbatim labels keep their own prefix even when the hint disagrees.
    expect(parsePeriodLabel("FY 2026", "program_year")?.label).toBe("FY 2026");
  });

  it("preserves unparseable labels verbatim with a null year", () => {
    expect(parsePeriodLabel("TBD")).toMatchObject({ raw: "TBD", year: null, label: "TBD" });
    expect(parsePeriodLabel("")).toBeNull();
    expect(parsePeriodLabel(undefined)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Fixtures shaped like real plans
// ---------------------------------------------------------------------------

let nextId = 1;
function measure(overrides: Partial<Measure>): Measure {
  return { id: nextId++, name: "Test measure", ...overrides } as Measure;
}

/** DOL pattern: a 5-year forward target trajectory in program years. */
function dolMeasure(): Measure {
  return measure({
    name: "Employment rate for participants",
    measurement_instances: [2026, 2027, 2028, 2029, 2030].map((year, index) => ({
      id: nextId++,
      performance_indicator_id: 0,
      target_value: `${50 + index}.0%`,
      target_year: `PY ${year}`,
      period_type: "program_year",
    })),
  });
}

/** SSS pattern: one instance, sometimes with a compound target string. */
function sssCompoundMeasure(): Measure {
  return measure({
    name: "Readiness posture",
    measurement_instances: [
      {
        id: nextId++,
        performance_indicator_id: 0,
        target_value: "FY26: 75%; FY27: 85%; FY28-30: 90%",
        target_year: "FY26-FY30",
      },
    ],
  });
}

/** OSC pattern: a single quantified target. */
function singleTargetMeasure(): Measure {
  return measure({
    name: "Case processing time",
    measurement_instances: [
      {
        id: nextId++,
        performance_indicator_id: 0,
        baseline_value: "310",
        baseline_year: "2024",
        target_value: "270",
        target_year: "FY 2030",
      },
    ],
  });
}

/** EXIM pattern: qualitative target text, untyped. */
function qualitativeTargetMeasure(): Measure {
  return measure({
    name: "Unified licensing portal",
    measurement_instances: [
      {
        id: nextId++,
        performance_indicator_id: 0,
        target_value: "Operational",
        target_year: "FY27",
      },
    ],
  });
}

/** Treasury pattern: name-only shells with an explicit indicator_type. */
function shellMeasure(indicatorType?: string): Measure {
  return measure({ name: "Named indicator", indicator_type: indicatorType });
}

describe("measurePoints", () => {
  it("emits one point per populated kind, sorted chronologically", () => {
    const points = measurePoints(singleTargetMeasure());
    expect(points.map((point) => point.kind)).toEqual(["baseline", "target"]);
    expect(points[0].period?.year).toBe(2024);
    expect(points[1].period?.year).toBe(2030);
  });

  it("emits baseline, actual, and target separately without fabricating a composite number", () => {
    const points = measurePoints(
      measure({
        unit: "Percent",
        measurement_instances: [
          {
            id: nextId++,
            performance_indicator_id: 0,
            baseline_value: "48 percent",
            baseline_year: "FY2025",
            actual_value: "60 percent",
            actual_year: "FY2026",
            target_value:
              "Starting point: 48 percent (FY2025 baseline); FY2027 target: 70 percent",
            target_year: "FY2027",
          },
        ],
      })
    );

    expect(points.map((point) => point.kind)).toEqual(["baseline", "actual", "target"]);
    expect(points.map((point) => point.value.numeric)).toEqual([48, 60, null]);
    expect(points[2].value.raw).toBe(
      "Starting point: 48 percent (FY2025 baseline); FY2027 target: 70 percent"
    );
  });

  it("keeps qualitative values as points with null numerics", () => {
    const points = measurePoints(sssCompoundMeasure());
    expect(points).toHaveLength(1);
    expect(points[0].value.numeric).toBeNull();
    expect(points[0].value.raw).toBe("FY26: 75%; FY27: 85%; FY28-30: 90%");
  });

  it("falls back to measure-level fields only when there are no instances", () => {
    const fromFields = measurePoints(
      measure({ target_value: "95%", target_year: "FY 2028" })
    );
    expect(fromFields).toHaveLength(1);
    expect(fromFields[0].value.numeric).toBe(95);

    // With instances present the measure-level fields (API-derived from the
    // same instances) must be ignored to avoid double counting.
    const withInstances = dolMeasure();
    withInstances.target_value = "54.0%";
    withInstances.target_year = "PY 2030";
    expect(measurePoints(withInstances)).toHaveLength(5);
  });

  it("sorts undated points last", () => {
    const points = measurePoints(
      measure({
        measurement_instances: [
          { id: 1, performance_indicator_id: 0, baseline_value: "12" },
          { id: 2, performance_indicator_id: 0, target_value: "20", target_year: "FY27" },
        ],
      })
    );
    expect(points.map((point) => point.kind)).toEqual(["target", "baseline"]);
  });
});

describe("hasChartableMeasureTrend", () => {
  it("requires two distinct dated numeric values", () => {
    expect(hasChartableMeasureTrend(singleTargetMeasure())).toBe(true);
    expect(
      hasChartableMeasureTrend(
        measure({
          measurement_instances: [
            {
              id: nextId++,
              performance_indicator_id: 0,
              target_value:
                "90 percent FY2026 Q4 target FY2025 4th Quarter Results: Good Standing: 97.82 percent",
              target_year: "FY 2026",
              actual_value: "Good Standing: 97.82 percent; Total Population: 53,561",
              actual_year: "FY 2025 Q4",
            },
            {
              id: nextId++,
              performance_indicator_id: 0,
              target_value: "95 percent",
              target_year: "FY 2027",
            },
          ],
        })
      )
    ).toBe(false);
  });
});

describe("classifyMeasure + partitionForModules", () => {
  function normalizedFixture(source: Measure) {
    const goal: Goal = {
      id: 900,
      title: "Goal",
      objectives: [{ id: 901, title: "Objective", measures: [source] }],
    } as Goal;
    return collectPlanMeasures([goal], [])[0];
  }

  it("classifies the four real-world plan patterns", () => {
    expect(normalizedFixture(dolMeasure())).toMatchObject({
      tier: "trajectory",
      kind: "metric",
      kindSource: "inferred",
    });
    expect(normalizedFixture(singleTargetMeasure())).toMatchObject({
      tier: "trajectory", // baseline 2024 + target 2030 = two dated numerics
      kind: "metric",
    });
    expect(normalizedFixture(qualitativeTargetMeasure())).toMatchObject({
      tier: "named-only",
      kind: "milestone",
      kindSource: "inferred",
    });
    expect(normalizedFixture(shellMeasure("milestone"))).toMatchObject({
      tier: "named-only",
      kind: "milestone",
      kindSource: "explicit",
    });
    expect(normalizedFixture(shellMeasure("metric"))).toMatchObject({
      tier: "named-only",
      kind: "metric",
      kindSource: "explicit",
    });
    expect(normalizedFixture(shellMeasure())).toMatchObject({
      tier: "named-only",
      kind: "milestone",
      kindSource: "inferred",
    });
  });

  it("treats 'indicator' as a legacy synonym for metric", () => {
    expect(classifyMeasure(shellMeasure("Indicator"), []).kind).toBe("metric");
    expect(classifyMeasure(shellMeasure("Indicator"), []).kindSource).toBe("explicit");
  });

  it("assigns every measure to exactly one module", () => {
    const entries = [
      normalizedFixture(dolMeasure()), // → trajectories
      normalizedFixture(
        measure({
          name: "Single value",
          measurement_instances: [
            { id: nextId++, performance_indicator_id: 0, target_value: "80%", target_year: "FY27" },
          ],
        })
      ), // → commitments
      normalizedFixture(qualitativeTargetMeasure()), // → milestones (qualitative target)
      normalizedFixture(shellMeasure("milestone")), // → milestones (explicit)
      normalizedFixture(shellMeasure("metric")), // → inventory (named-only metric)
      normalizedFixture(shellMeasure()), // → inventory (untyped, no values)
    ];
    const partition = partitionForModules(entries);
    expect(partition.trajectories).toHaveLength(1);
    expect(partition.commitments).toHaveLength(1);
    expect(partition.milestones).toHaveLength(2);
    expect(partition.inventory).toHaveLength(2);
    const assigned =
      partition.trajectories.length +
      partition.commitments.length +
      partition.milestones.length +
      partition.inventory.length;
    expect(assigned).toBe(entries.length);
  });
});

describe("collectPlanMeasures", () => {
  it("collects from goals, objectives, plan elements, nested children, and document elements, deduping by id", () => {
    const shared = measure({ name: "Shared measure" });
    const goal: Goal = {
      id: 1,
      title: "Goal 1",
      measures: [measure({ name: "Direct goal measure" })],
      plan_elements: [
        {
          id: 10,
          document_id: 1,
          element_type: "desired_outcome",
          measures: [measure({ name: "Goal-level outcome measure" })],
          children: [
            {
              id: 11,
              document_id: 1,
              element_type: "subgoal",
              measures: [measure({ name: "Nested element measure" })],
            },
          ],
        },
      ],
      objectives: [
        {
          id: 20,
          title: "Objective",
          measures: [shared],
          plan_elements: [
            {
              id: 21,
              document_id: 1,
              element_type: "sub_objective",
              // Same measure reachable twice — must not double count.
              measures: [shared, measure({ name: "Strategy measure" })],
            },
          ],
        },
      ],
    } as unknown as Goal;
    const documentElements = [
      {
        id: 30,
        document_id: 1,
        element_type: "callout",
        measures: [measure({ name: "Document-level measure" })],
      },
    ];

    const collected = collectPlanMeasures([goal], documentElements as never);
    expect(collected.map((entry) => entry.measure.name)).toEqual([
      "Direct goal measure",
      "Goal-level outcome measure",
      "Nested element measure",
      "Shared measure",
      "Strategy measure",
      "Document-level measure",
    ]);
    // First context wins: the shared measure keeps its objective attribution.
    const sharedEntry = collected.find((entry) => entry.measure.name === "Shared measure");
    expect(sharedEntry?.objective?.id).toBe(20);
    expect(sharedEntry?.element).toBeUndefined();
  });

  it("resolves goal/objective back-links on element-attached measures (Treasury pattern)", () => {
    // goal.plan_elements includes objective-level elements; the measure must
    // keep its owning objective via element.objective_id.
    const goal: Goal = {
      id: 1,
      title: "Goal 1",
      plan_elements: [
        {
          id: 10,
          document_id: 1,
          objective_id: 20,
          element_type: "sub_objective",
          measures: [measure({ name: "Element-homed indicator" })],
        },
      ],
      objectives: [{ id: 20, title: "Objective 1.1", measures: [] }],
    } as unknown as Goal;

    const [entry] = collectPlanMeasures([goal], []);
    expect(entry.objective?.id).toBe(20);
    expect(entry.goal?.id).toBe(1);

    // Document-level elements resolve their goal back-link the same way.
    const docElement = {
      id: 30,
      document_id: 1,
      goal_id: 1,
      element_type: "callout",
      measures: [measure({ name: "Document-level with goal link" })],
    };
    const collected = collectPlanMeasures([goal], [docElement] as never);
    const docEntry = collected.find(
      (item) => item.measure.name === "Document-level with goal link"
    );
    expect(docEntry?.goal?.id).toBe(1);
  });

  it("resolves an attached APG measure's parent performance goal without changing its direct owner", () => {
    const apgMeasure = measure({
      name: "Safety Champions participants",
      goal_id: 2,
      objective_id: 20,
    });
    const performanceGoal = {
      id: 30,
      document_id: 1,
      objective_id: 20,
      element_type: "subgoal",
      agency_label: "Performance Goal",
      title: "Improve workplace safety",
      stakeholder_relations: [],
    };
    const root: Goal = {
      id: 1,
      title: "Protecting workers",
      objectives: [
        {
          id: 20,
          goal_id: 1,
          title: "Promote compliance",
          measures: [],
          plan_elements: [performanceGoal],
        },
      ],
    } as unknown as Goal;
    const attached: Goal = {
      id: 2,
      title: "Expand Safety Champions",
      goal_kind: "agency_priority_goal",
      parent_plan_element_id: 30,
      measures: [apgMeasure],
      objectives: [],
    };

    // The API returns all goals flat and does not guarantee that a parent is
    // encountered before its attached Goal.
    const [entry] = collectPlanMeasures([attached, root], []);

    expect(entry.goal).toBe(attached);
    expect(entry.measure.goal_id).toBe(2);
    expect(entry.element).toBeUndefined();
    expect(entry.ownershipParentElement).toBe(performanceGoal);
    expect(entry.objective?.id).toBe(20);
    expect(entry.groupGoal).toBe(root);
  });
});

describe("buildPlanMeasureAnalytics", () => {
  it("rolls up plan and goal summaries", () => {
    const goal: Goal = {
      id: 1,
      title: "Goal 1",
      objectives: [
        {
          id: 2,
          title: "Objective",
          measures: [dolMeasure(), singleTargetMeasure(), shellMeasure("milestone")],
        },
      ],
    } as unknown as Goal;

    const analytics = buildPlanMeasureAnalytics([goal], []);
    expect(analytics.hasMeasures).toBe(true);
    expect(analytics.summary.total).toBe(3);
    expect(analytics.summary.byTier.trajectory).toBe(2);
    expect(analytics.summary.byTier["named-only"]).toBe(1);
    expect(analytics.summary.withQuantifiedTargets).toBe(2);
    expect(analytics.summary.pctWithTargets).toBe(67);
    expect(analytics.summary.yearRange).toEqual({ min: 2024, max: 2030 });
    expect(analytics.byGoalId.get(1)).toMatchObject({ total: 3, withTargets: 2 });
  });

  it("reports an empty plan as having no measures", () => {
    const analytics = buildPlanMeasureAnalytics([], []);
    expect(analytics.hasMeasures).toBe(false);
    expect(analytics.summary.yearRange).toBeNull();
  });
});
