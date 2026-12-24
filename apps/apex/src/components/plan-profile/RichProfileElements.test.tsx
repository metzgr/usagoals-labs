import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { StrategicPlanElement } from "@/api/client";
import {
  DocumentValuesList,
  semanticElementText,
  StructuredElementList,
} from "./RichProfileElements";

function element(
  overrides: Partial<StrategicPlanElement>
): StrategicPlanElement {
  return {
    id: 1,
    document_id: 1622,
    element_type: "why_statement",
    ...overrides,
  };
}

describe("rich profile semantic element text", () => {
  it("prefers exact text_value over a split title and description", () => {
    const exact =
      "The opening sentence names the policy. The remainder preserves every source-authored detail.";

    expect(
      semanticElementText(
        element({
          title: "The opening sentence names the policy.",
          description: "The remainder preserves every source-authored detail.",
          text_value: exact,
        })
      )
    ).toBe(exact);
  });

  it("reconstructs legacy split elements without dropping or repeating text", () => {
    expect(
      semanticElementText(
        element({
          title: "Opening sentence.",
          description: "Remainder of the narrative.",
        })
      )
    ).toBe("Opening sentence.\n\nRemainder of the narrative.");

    expect(
      semanticElementText(
        element({
          title: "Opening sentence.",
          description: "Opening sentence. Remainder of the narrative.",
        })
      )
    ).toBe("Opening sentence. Remainder of the narrative.");
  });

  it("does not collapse a title merely because it recurs later", () => {
    expect(
      semanticElementText(
        element({
          title: "Operating environment.",
          description:
            "The plan first explains its mission. Operating environment. It then identifies constraints.",
        })
      )
    ).toBe(
      "Operating environment.\n\nThe plan first explains its mission. Operating environment. It then identifies constraints."
    );
  });

  it("preserves an independent description when text_value is only the title", () => {
    expect(
      semanticElementText(
        element({
          title: "Operating environment.",
          text_value: "Operating environment.",
          description:
            "Market conditions and partner capacity may affect delivery.",
        })
      )
    ).toBe(
      "Operating environment.\n\nMarket conditions and partner capacity may affect delivery."
    );
  });
});

describe("rich profile document values", () => {
  it("renders all labeled and unlabeled values and omits an empty section", () => {
    const html = renderToStaticMarkup(
      <DocumentValuesList
        values={[
          "Integrity: We do the right thing.",
          "Stewardship: We protect the taxpayer.",
          "Accountability: We own our commitments.",
          "Leadership: We empower each other.",
        ]}
      />
    );

    expect(html).toContain(">Values<");
    expect(html).toContain('class="font-semibold">Integrity: </span>');
    expect(html).toContain("We protect the taxpayer.");
    expect(html).toContain("We own our commitments.");
    expect(html).toContain("We empower each other.");
    expect(renderToStaticMarkup(<DocumentValuesList values={[]} />)).toBe("");
  });
});

describe("rich profile structured elements", () => {
  it("renders source-authored text without synthetic fallback copy", () => {
    const sourceText =
      "Teams will coordinate implementation across programs and regional offices.";
    const implementationStep = element({
      id: 2,
      element_type: "how_statement",
      agency_label: "Implementation Step",
      text_value: sourceText,
      source_page: 22,
      source_heading: "Implementation",
    });
    const html = renderToStaticMarkup(
      <StructuredElementList
        elements={[implementationStep]}
        onOpen={() => undefined}
      />
    );

    expect(html).toContain(sourceText);
    expect(html).toContain("rounded-full bg-foreground");
    expect(html).toContain(
      "decoration-1 underline-offset-4 hover:underline"
    );
    expect(html).not.toContain("Implementation Step");
    expect(html).not.toContain("Narrative shown in");
    expect(html).not.toContain("Source:");
    expect(html).not.toContain("p. 22");
  });

  it("renders full semantic text without inline classification or source metadata", () => {
    const externalFactor = element({
      id: 3,
      element_type: "external_factor",
      agency_label: "External Factor",
      title: "Global market conditions.",
      description: "Demand and financing conditions may change during delivery.",
      text_value:
        "Global market conditions. Demand and financing conditions may change during delivery.",
      source_page: 12,
      source_heading: "External Factors",
    });
    const target = element({
      id: 4,
      element_type: "target_statement",
      agency_label: "Key Milestone",
      title: "Submission of proposal to Congress",
      source_page: 27,
      source_heading: "Key Milestones",
    });
    const html = renderToStaticMarkup(
      <StructuredElementList
        elements={[externalFactor, target]}
        onOpen={() => undefined}
      />
    );

    expect(html).toContain(
      "Global market conditions. Demand and financing conditions may change during delivery."
    );
    expect(html).toContain("Submission of proposal to Congress");
    expect(html).not.toContain("External Factor");
    expect(html).not.toContain("Key Milestone");
    expect(html).not.toContain("Source:");
    expect(html).not.toContain("p. 12");
    expect(html).not.toContain("p. 27");
    expect(html).not.toContain("data-semantic-deduplicated");
  });

  it("renders the same plain bullet when source details are absent", () => {
    const html = renderToStaticMarkup(
      <StructuredElementList
        elements={[
          element({
            id: 5,
            element_type: "how_statement",
            text_value: "Teams will coordinate delivery across functions.",
          }),
        ]}
        onOpen={() => undefined}
      />
    );

    expect(html).toContain("Teams will coordinate delivery across functions.");
    expect(html).toContain("<button");
    expect(html).not.toContain("Source details unavailable");
  });

  it("keeps primary and description provenance out of the narrative row", () => {
    const html = renderToStaticMarkup(
      <StructuredElementList
        elements={[
          element({
            id: 6,
            element_type: "external_factor",
            text_value: "Demand conditions may affect delivery.",
            source_heading: "External Factors",
            source_page: 12,
            description_source_heading: "Supporting Narrative",
            description_source_page: 13,
          }),
        ]}
        onOpen={() => undefined}
      />
    );

    expect(html).toContain("Demand conditions may affect delivery.");
    expect(html).not.toContain("External Factors");
    expect(html).not.toContain("Supporting Narrative");
    expect(html).not.toContain("p. 12");
    expect(html).not.toContain("p. 13");
  });
});
