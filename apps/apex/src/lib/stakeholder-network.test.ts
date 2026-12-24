import { describe, expect, it } from "vitest";

import type {
  Goal,
  Measure,
  Objective,
  PlanElementStakeholderRelation,
  StrategicPlanElement,
} from "@/api/client";
import type { NormalizedMeasure } from "./measure-analytics";
import {
  buildStakeholderNetwork,
  hasOwnershipChart,
  nearestStakeholderKeys,
} from "./stakeholder-network";

let relationId = 0;

function rel(abbreviation: string, name?: string): PlanElementStakeholderRelation {
  relationId += 1;
  return {
    id: relationId,
    document_id: 1,
    stakeholder_id: relationId,
    stakeholder: { id: relationId, name: name ?? `${abbreviation} Full Name`, abbreviation },
  };
}

let measureId = 0;

function entry({
  relationsOnElement,
  relationsOnOwnershipParent,
  relationsOnObjective,
  relationsOnGoal,
  parentPlanElementId,
  goalId = 1,
}: {
  relationsOnElement?: PlanElementStakeholderRelation[];
  relationsOnOwnershipParent?: PlanElementStakeholderRelation[];
  relationsOnObjective?: PlanElementStakeholderRelation[];
  relationsOnGoal?: PlanElementStakeholderRelation[];
  parentPlanElementId?: number;
  goalId?: number | null;
}): NormalizedMeasure {
  measureId += 1;
  const measure = { id: measureId, name: `Measure ${measureId}` } as Measure;
  const element = relationsOnElement
    ? ({ id: 900 + measureId, element_type: "measure_group", stakeholder_relations: relationsOnElement } as unknown as StrategicPlanElement)
    : undefined;
  const objective = relationsOnObjective
    ? ({ id: 500 + measureId, title: "Objective", stakeholder_relations: relationsOnObjective } as unknown as Objective)
    : undefined;
  const ownershipParentElement =
    relationsOnOwnershipParent !== undefined
      ? ({
          id: 700 + measureId,
          element_type: "subgoal",
          agency_label: "Performance Goal",
          stakeholder_relations: relationsOnOwnershipParent,
        } as unknown as StrategicPlanElement)
      : undefined;
  const goal =
    goalId === null
      ? undefined
      : ({
          id: goalId,
          title: `Goal ${goalId}`,
          objectives: [],
          stakeholder_relations: relationsOnGoal,
          parent_plan_element_id: ownershipParentElement?.id ?? parentPlanElementId,
        } as unknown as Goal);
  return {
    measure,
    goal,
    objective,
    element,
    ownershipParentElement,
    points: [],
    numericPoints: [],
    tier: "named-only",
    kind: "metric",
    kindSource: "inferred",
    yearRange: null,
  };
}

describe("nearestStakeholderKeys", () => {
  it("keeps parenthesized canonical abbreviations as one stakeholder", () => {
    const stakeholder = {
      id: 19,
      name: "Office of the Under Secretary of War for Personnel and Readiness",
      abbreviation: "OUSW(P&R)",
    };
    const expanded = {
      ...rel("IGNORED"),
      mention_text: `${stakeholder.name} (OUSW(P&R))`,
      stakeholder,
    };
    const abbreviated = {
      ...rel("IGNORED"),
      mention_text: "OUSW(P&R)",
      stakeholder,
    };

    const item = entry({ relationsOnElement: [expanded, abbreviated] });

    expect(nearestStakeholderKeys(item)).toEqual(new Set(["ousw(p&r)"]));
    expect(buildStakeholderNetwork([item]).nodes).toHaveLength(1);
  });

  it("prefers element relations over objective and goal", () => {
    const e = entry({
      relationsOnElement: [rel("ETA")],
      relationsOnObjective: [rel("OSHA")],
      relationsOnGoal: [rel("DOL")],
    });
    expect(nearestStakeholderKeys(e)).toEqual(new Set(["eta"]));
  });

  it("falls back to objective, then goal", () => {
    const viaObjective = entry({ relationsOnObjective: [rel("OSHA")], relationsOnGoal: [rel("DOL")] });
    expect(nearestStakeholderKeys(viaObjective)).toEqual(new Set(["osha"]));
    const viaGoal = entry({ relationsOnGoal: [rel("DOL")] });
    expect(nearestStakeholderKeys(viaGoal)).toEqual(new Set(["dol"]));
  });

  it("inherits only lead organizations from an attached APG's parent performance goal", () => {
    const item = entry({
      relationsOnOwnershipParent: [
        { ...rel("OSHA"), role: "lead" },
        { ...rel("MSHA"), role: "support" },
      ],
      relationsOnObjective: [rel("OSHA"), rel("MSHA"), rel("WHD"), rel("VETS")],
    });

    expect(nearestStakeholderKeys(item)).toEqual(new Set(["osha"]));
  });

  it("fails closed when an attached APG's parent element is unresolved", () => {
    const item = entry({
      parentPlanElementId: 999,
      relationsOnObjective: [rel("OSHA"), rel("MSHA"), rel("WHD"), rel("VETS")],
    });

    expect(nearestStakeholderKeys(item)).toEqual(new Set());
  });

  it("returns empty for measures with no stakeholders anywhere", () => {
    expect(nearestStakeholderKeys(entry({}))).toEqual(new Set());
  });
});

describe("buildStakeholderNetwork", () => {
  it("returns an empty network for no measures", () => {
    const network = buildStakeholderNetwork([]);
    expect(network.nodes).toEqual([]);
    expect(network.links).toEqual([]);
    expect(network.totalOrgs).toBe(0);
    expect(network.measuresWithStakeholders).toBe(0);
  });

  it("counts co-occurrence weight and shared measure ids, keys ordered a < b", () => {
    const m1 = entry({ relationsOnGoal: [rel("HHS"), rel("DEA")] });
    const m2 = entry({ relationsOnGoal: [rel("HHS"), rel("DEA")] });
    const m3 = entry({ relationsOnGoal: [rel("HHS")] });
    const network = buildStakeholderNetwork([m1, m2, m3]);

    expect(network.totalOrgs).toBe(2);
    expect(network.measuresWithStakeholders).toBe(3);
    const hhs = network.nodes.find((node) => node.key === "hhs");
    expect(hhs?.measureCount).toBe(3);
    expect(network.links).toHaveLength(1);
    const link = network.links[0];
    expect(link.a).toBe("dea");
    expect(link.b).toBe("hhs");
    expect(link.weight).toBe(2);
    expect(link.sharedMeasureIds).toEqual([m1.measure.id, m2.measure.id]);
  });

  it("dedupes repeated relations for the same org on one measure (no self-links)", () => {
    const m = entry({ relationsOnGoal: [rel("HHS"), rel("HHS", "Health and Human Services")] });
    const network = buildStakeholderNetwork([m]);
    expect(network.nodes).toHaveLength(1);
    expect(network.nodes[0].measureCount).toBe(1);
    expect(network.links).toHaveLength(0);
  });

  it("caps nodes to maxNodes by involvement, keeps totalOrgs, drops dangling links", () => {
    // ORG0 appears on 3 measures, ORG1 on 2; ORG2..ORG4 on 1 each.
    const heavy = [0, 1, 2].map(() => entry({ relationsOnGoal: [rel("ORG0"), rel("ORG1")] }));
    heavy[2] = entry({ relationsOnGoal: [rel("ORG0")] });
    const light = [2, 3, 4].map((n) => entry({ relationsOnGoal: [rel("ORG0"), rel(`ORG${n}`)] }));
    const network = buildStakeholderNetwork([...heavy, ...light], { maxNodes: 2 });

    expect(network.totalOrgs).toBe(5);
    expect(network.nodes.map((node) => node.key)).toEqual(["org0", "org1"]);
    // Only the org0–org1 link survives; org0–org2.. links are dangling.
    expect(network.links).toHaveLength(1);
    expect(network.links[0].weight).toBe(2);
  });

  it("shows at most the top 15 stakeholders by default", () => {
    const measures = Array.from({ length: 17 }, (_, index) =>
      entry({ relationsOnGoal: [rel(`ORG${index}`)] })
    );
    const network = buildStakeholderNetwork(measures);

    expect(network.totalOrgs).toBe(17);
    expect(network.nodes).toHaveLength(15);
  });

  it("supports an ownership chart for separately owned measures without co-ownership links", () => {
    const network = buildStakeholderNetwork([
      entry({ relationsOnGoal: [rel("ETA")] }),
      entry({ relationsOnGoal: [rel("OSHA")] }),
    ]);

    expect(network.nodes).toHaveLength(2);
    expect(network.links).toHaveLength(0);
    expect(hasOwnershipChart(network)).toBe(true);
  });

  it("covers DOL APG measures through their parent owners without shared-measure links", () => {
    const objectiveRelations = () => [
      rel("OSHA"),
      rel("MSHA"),
      rel("WHD"),
      rel("VETS"),
    ];
    const network = buildStakeholderNetwork([
      entry({
        relationsOnOwnershipParent: [{ ...rel("ETA"), role: "lead" }],
        relationsOnObjective: [rel("ETA")],
      }),
      entry({
        relationsOnOwnershipParent: [{ ...rel("OSHA"), role: "lead" }],
        relationsOnObjective: objectiveRelations(),
      }),
      entry({
        relationsOnOwnershipParent: [{ ...rel("WHD"), role: "lead" }],
        relationsOnObjective: objectiveRelations(),
      }),
      entry({
        relationsOnOwnershipParent: [{ ...rel("WHD"), role: "lead" }],
        relationsOnObjective: objectiveRelations(),
      }),
    ]);

    expect(network.measuresWithStakeholders).toBe(4);
    expect(network.nodes.map((node) => [node.key, node.measureCount])).toEqual([
      ["whd", 2],
      ["eta", 1],
      ["osha", 1],
    ]);
    expect(network.links).toEqual([]);
  });

  it("uses the Organizations stat instead of a chart for one owner", () => {
    const network = buildStakeholderNetwork([entry({ relationsOnGoal: [rel("ETA")] })]);

    expect(hasOwnershipChart(network)).toBe(false);
  });

  it("orders nodes by goal cluster in plan order, hubs first, goal-less last", () => {
    const goal2First = entry({ relationsOnGoal: [rel("B2"), rel("A2")], goalId: 2 });
    const goal2Again = entry({ relationsOnGoal: [rel("A2")], goalId: 2 });
    const goal1 = entry({ relationsOnGoal: [rel("C1")], goalId: 1 });
    const planWide = entry({ relationsOnObjective: [rel("PW")], goalId: null });
    // Plan order: goal 2 seen first, then goal 1, then goal-less.
    const network = buildStakeholderNetwork([goal2First, goal2Again, goal1, planWide]);

    expect(network.nodes.map((node) => node.key)).toEqual(["a2", "b2", "c1", "pw"]);
    expect(network.nodes[0].measureCount).toBe(2); // hub first within cluster
    expect(network.nodes[3].primaryGoalId).toBeNull();
  });

  it("is deterministic across runs", () => {
    const build = () => {
      const measures = [
        entry({ relationsOnGoal: [rel("X"), rel("Y")], goalId: 1 }),
        entry({ relationsOnGoal: [rel("Y"), rel("Z")], goalId: 2 }),
      ];
      return buildStakeholderNetwork(measures);
    };
    const a = build();
    const b = build();
    expect(a.nodes.map((node) => node.key)).toEqual(b.nodes.map((node) => node.key));
    expect(a.links.map((link) => `${link.a}|${link.b}:${link.weight}`)).toEqual(
      b.links.map((link) => `${link.a}|${link.b}:${link.weight}`)
    );
  });
});
