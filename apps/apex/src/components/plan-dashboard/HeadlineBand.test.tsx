import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { NormalizedMeasure } from "@/lib/measure-analytics";
import type { StakeholderNetwork } from "@/lib/stakeholder-network";
import { HeadlineBand } from "./HeadlineBand";

vi.mock("./StakeholderArcDiagram", () => ({
  StakeholderArcDiagram: ({ network: value }: { network: StakeholderNetwork }) => (
    <div data-testid="ownership-chart">{value.nodes.length} organizations</div>
  ),
}));

const measure = {
  measure: { id: 1, name: "Workers served" },
  points: [],
  numericPoints: [],
  tier: "named-only",
  kind: "metric",
  kindSource: "inferred",
  yearRange: null,
} as NormalizedMeasure;

function network(organizationCount: number): StakeholderNetwork {
  return {
    nodes: Array.from({ length: organizationCount }, (_, index) => ({
      key: `org-${index}`,
      label: `ORG${index}`,
      measureCount: 1,
      primaryGoalId: null,
    })),
    links: [],
    totalOrgs: organizationCount,
    measuresWithStakeholders: organizationCount > 0 ? 1 : 0,
    minWeightShown: 1,
  };
}

describe("HeadlineBand ownership summary", () => {
  it("uses product terminology and renders ownership without co-ownership links", () => {
    const html = renderToStaticMarkup(
      <HeadlineBand
        measures={[measure]}
        measureNoun="indicator"
        network={network(2)}
        showOwnership
      />
    );

    expect(html).toContain(">Measures<");
    expect(html).toContain(">Organizations<");
    expect(html).toContain(">Ownership<");
    expect(html).toContain('data-testid="ownership-chart"');
    expect(html).toContain("2 organizations");
    expect(html).not.toContain(">Indicators<");
    expect(html).not.toContain(">Stakeholders<");
    expect(html).not.toContain(">Network<");
  });

  it("retains the Organizations stat when one owner does not warrant a chart", () => {
    const html = renderToStaticMarkup(
      <HeadlineBand
        measures={[measure]}
        measureNoun="measure"
        network={network(1)}
        showOwnership={false}
      />
    );

    expect(html).toContain(">Measures<");
    expect(html).toContain(">Organizations<");
    expect(html).not.toContain(">Ownership<");
  });
});
