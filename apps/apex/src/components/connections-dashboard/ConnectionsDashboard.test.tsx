import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type {
  Goal,
  PlanConnectionDetail,
  PlanConnectionsResponse,
} from "@/api/client";
import { Sheet } from "@/components/ui/sheet";

vi.mock("@/components/CitationDialog", () => ({
  CitationDialog: () => null,
}));

import { ConnectionDetailContent } from "./ConnectionDetailSheet";
import {
  buildConnectionGroups,
  buildConnectionRollups,
  connectionMatchesPriority,
  connectionMatchesQuery,
  ConnectionsDashboard,
} from "./ConnectionsDashboard";
import {
  buildConnectionsSummary,
  connectionTypeLabel,
} from "./ConnectionsSummary";
import { connectionSourceTypesForResponse } from "./connection-source";

const goals = [
  {
    id: 10,
    number: "Chapter 10",
    title: "Sustain long-term progress",
    objectives: [
      {
        id: 101,
        goal_id: 10,
        number: "10.1",
        title: "Maintain capacity",
        measures: [],
      },
    ],
  },
  {
    id: 2,
    number: "Chapter 2",
    title: "Protect communities",
    objectives: [
      {
        id: 22,
        goal_id: 2,
        number: "2.10",
        title: "Expand recovery",
        measures: [],
      },
      {
        id: 21,
        goal_id: 2,
        number: "2.2",
        title: "Prevent harms",
        measures: [],
      },
    ],
  },
] as Goal[];

const connection: PlanConnectionDetail = {
  id: 501,
  anchor_goal: {
    id: 2,
    number: "Chapter 2",
    title: "Protect communities",
  },
  anchor_objective: { id: 21, number: "2.2", title: "Prevent harms" },
  source_plan: {
    id: 88,
    title: "FY 2026–2030 Housing Strategy",
    agency_name: "Department of Housing",
    agency_abbreviation: "HUD",
  },
  target: {
    type: "objective",
    id: 8802,
    number: "3.1",
    title: "Improve housing stability",
    profile_href: "/extraction/88?view=text#objective-8802",
  },
  summary: "Stable housing supports prevention and recovery",
  connection_type: "shared_capability_or_data",
  confidence: "high",
  rationale: [
    "Housing stability is a documented protective factor.",
    "The source program already reaches the population named by the objective.",
    "It is unclear whether a shared delivery process already exists.",
  ].join("\n"),
  potential_actions: [
    "Where could one annual implementation milestone be aligned?",
    "What outcome evidence would be most useful to share during a quarterly review?",
    "How could the teams test whether the connection changes a delivery decision?",
  ],
  evidence: [
    {
      id: 1,
      side: "anchor",
      document_id: 4,
      document_title: "National Drug Control Strategy",
      entity_type: "objective",
      entity_id: 21,
      entity_number: "2.2",
      entity_title: "Prevent harms",
      profile_href: "/extraction/4?view=text#objective-21",
      source_field: "description",
      source_page: 24,
      quote: "Strengthen protective factors in communities.",
    },
    {
      id: 2,
      side: "target",
      document_id: 88,
      document_title: "FY 2026–2030 Housing Strategy",
      entity_type: "objective",
      entity_id: 8802,
      entity_number: "3.1",
      entity_title: "Improve housing stability",
      profile_href: "/extraction/88?view=text#objective-8802",
      source_field: "source_text",
      source_page: 15,
      quote: "Coordinate housing stability services with prevention partners.",
    },
  ],
  scores: { evidence_strength: 4, strategic_value: 3 },
  reviewer_outputs: [{ reviewer: "policy", verdict: "accept" }],
  adjudication: { decision: "accepted", reason: "Evidence is bilateral." },
  run_id: 9,
  provider: "fixture",
  model: "reviewed-demo",
  generation_mode: "demo",
  reviewer_provider: "codex-agent",
  reviewer_model: "gpt-5",
  reviewer_mode: "demo",
  prompt_version: "connections-v1",
  scoring_version: "evidence-v1",
  published_at: "2026-07-31T12:00:00Z",
};

const response: PlanConnectionsResponse = {
  document_id: 4,
  available: true,
  run_id: 9,
  published_at: "2026-07-31T12:00:00Z",
  total: 1,
  connections: [connection],
};

const aiConnection: PlanConnectionDetail = {
  ...connection,
  id: null,
  connection_key: "ai-use-case:department-of-justice:doj-0347",
  source_type: "ai_use_case_inventory",
  source_plan: null,
  source: {
    key: "department-of-justice:fy-2025",
    label: "DOJ FY 2025 AI Use Case Inventory",
    title: "DOJ FY 2025 AI Use Case Inventory",
    organization_name: "U.S. Department of Justice",
    abbreviation: "DOJ",
    url: "https://ai-inventory.app.cloud.gov/",
  },
  target: {
    type: "ai_use_case",
    id: "individual:department-of-justice:doj-0347",
    key: "individual:department-of-justice:doj-0347",
    title: "Litigation record synthesis",
    profile_href:
      "https://ai-inventory.app.cloud.gov/profiles/individual%3Adepartment-of-justice%3Adoj-0347",
  },
  summary: "DOJ is using AI to identify duplicate claims and litigation risks",
  analysis: [
    "DOJ reports a deployed system that synthesizes records and identifies duplicate claims.",
    "Its expected benefits include faster evidence review and more consistent settlements.",
    "It is unclear whether the system or its lessons can transfer beyond its current litigation context.",
  ],
  opportunities: [
    "Which strategy reviews face a similar burden of reconciling large, overlapping records?",
    "What safeguards would be needed before testing the approach with strategy data?",
    "Which lessons from DOJ's implementation could inform a limited pilot?",
  ],
  evidence: [
    {
      id: "problem_solved",
      side: "source",
      document_title: "DOJ FY 2025 AI Use Case Inventory",
      entity_type: "ai_use_case",
      entity_id: "individual:department-of-justice:doj-0347",
      entity_title: "Litigation record synthesis",
      source_url:
        "https://ai-inventory.app.cloud.gov/profiles/individual%3Adepartment-of-justice%3Adoj-0347",
      field_label: "Problem addressed",
      source_field: "problem_solved",
      quote: "Identify duplicate claims and inconsistencies between records.",
    },
    {
      id: "benefits",
      side: "source",
      document_title: "DOJ FY 2025 AI Use Case Inventory",
      entity_type: "ai_use_case",
      entity_id: "individual:department-of-justice:doj-0347",
      entity_title: "Litigation record synthesis",
      source_url:
        "https://ai-inventory.app.cloud.gov/profiles/individual%3Adepartment-of-justice%3Adoj-0347",
      field_label: "Expected benefits",
      source_field: "benefits",
      quote: "Faster evidence review and detection of duplicate claims.",
    },
    {
      id: "system_outputs",
      side: "source",
      document_title: "DOJ FY 2025 AI Use Case Inventory",
      entity_type: "ai_use_case",
      entity_id: "individual:department-of-justice:doj-0347",
      entity_title: "Litigation record synthesis",
      source_url:
        "https://ai-inventory.app.cloud.gov/profiles/individual%3Adepartment-of-justice%3Adoj-0347",
      field_label: "System outputs",
      source_field: "system_outputs",
      quote: "Document summaries, duplicate detection, and inconsistency flags.",
    },
  ],
};

const cbjConnection: PlanConnectionDetail = {
  ...connection,
  id: null,
  connection_key: "cbj:201:line-item-44",
  source_type: "congressional_budget_justification",
  source_plan: null,
  source: {
    key: "treasury-fy-2027-cbj",
    type: "congressional_budget_justification",
    label: "Treasury FY 2027 Congressional Budget Justification",
    title: "Treasury FY 2027 Congressional Budget Justification",
    organization_name: "U.S. Department of the Treasury",
    abbreviation: "Treasury",
    url: "/api/documents/201/pdf",
    external_id: "line-item-44",
  },
  target: {
    type: "cbj_line_item",
    id: 44,
    key: "line-item-44",
    title: "Financial Crimes Enforcement Network",
    profile_href: "/api/documents/201/pdf#page=44",
  },
  summary: "Treasury requests resources for cross-agency financial intelligence",
  analysis: [
    "The request would expand Treasury's capacity to analyze financial intelligence.",
    "That capability could support the anchor objective's disruption work.",
    "A budget request does not establish that the resources were enacted or deployed.",
  ],
  opportunities: [
    "Which shared intelligence requirements are sufficiently specific for joint planning?",
    "What enacted funding would be required before relying on this capability?",
    "How could the agencies test the connection without overstating the request?",
  ],
  evidence: [
    {
      id: "cbj-source-44",
      side: "source",
      document_id: 201,
      document_title: "Treasury FY 2027 Congressional Budget Justification",
      entity_type: "cbj_line_item",
      entity_id: 44,
      entity_title: "Financial Crimes Enforcement Network",
      profile_href: "/api/documents/201/pdf#page=44",
      field_label: "FY 2027 request",
      source_field: "statement_text",
      source_page: 44,
      quote: "The request expands analysis of financial intelligence across agencies.",
    },
  ],
};

describe("ConnectionsDashboard", () => {
  it("searches the same public list fields used by list and CSV endpoints", () => {
    for (const query of [
      "chapter 2",
      "protect communities",
      "2.2",
      "prevent harms",
      "housing strategy",
      "department of housing",
      "hud",
      "objective",
      "3.1",
      "housing stability",
      "stable housing",
      "shared_capability_or_data",
      "shared capability or data",
      "HIGH",
    ]) {
      expect(connectionMatchesQuery(connection, `  ${query}  `), query).toBe(true);
    }
    expect(connectionMatchesQuery(connection, "unrelated phrase")).toBe(false);
  });

  it("keeps only matching goals and objective folders", () => {
    const groups = buildConnectionGroups(goals, response.connections, "housing");

    expect(groups.map((group) => group.goal.id)).toEqual([2]);
    expect(groups[0].objectives.map(({ objective }) => objective.id)).toEqual([21]);
    expect(groups.flatMap((group) => group.objectives)).toHaveLength(1);
    expect(groups[0].objectives[0].connections).toHaveLength(1);
  });

  it("filters connections by anchor goal or objective priority", () => {
    expect(connectionMatchesPriority(connection, { goalId: 2 })).toBe(true);
    expect(connectionMatchesPriority(connection, { goalId: 10 })).toBe(false);
    expect(connectionMatchesPriority(connection, { objectiveId: 21 })).toBe(true);
    expect(connectionMatchesPriority(connection, { objectiveId: 22 })).toBe(false);

    expect(
      buildConnectionGroups(goals, response.connections, "", { objectiveId: 22 })
    ).toHaveLength(0);
  });

  it("filters generalized connections by source type", () => {
    expect(connectionMatchesQuery(aiConnection, "ai use case inventory")).toBe(true);
    expect(connectionMatchesQuery(aiConnection, "u.s. department of justice")).toBe(true);
    expect(connectionMatchesQuery(aiConnection, "department of justice")).toBe(true);
    expect(
      buildConnectionGroups(
        goals,
        [connection, aiConnection],
        "",
        null,
        "ai_use_case_inventory"
      )[0].objectives[0].connections
    ).toEqual([aiConnection]);
    expect(
      buildConnectionGroups(
        goals,
        [connection, aiConnection],
        "",
        null,
        "strategic_plan"
      )[0].objectives[0].connections
    ).toEqual([connection]);
    expect(connectionMatchesQuery(cbjConnection, "congressional budget justifications")).toBe(
      true
    );
    expect(
      buildConnectionGroups(
        goals,
        [connection, aiConnection, cbjConnection],
        "",
        null,
        "congressional_budget_justification"
      )[0].objectives[0].connections
    ).toEqual([cbjConnection]);

    const html = renderToStaticMarkup(
      <ConnectionsDashboard
        goals={goals}
        response={{ ...response, total: 2, connections: [connection, aiConnection] }}
        query=""
        sourceType="ai_use_case_inventory"
      />
    );
    expect(html).toContain("DOJ FY 2025 AI Use Case Inventory");
    expect(html).toContain("U.S. Department of Justice");
    expect(html).not.toContain("FY 2026–2030 Housing Strategy");
    expect(html).toContain(">1<");
  });

  it("uses the published source registry with a connection-list fallback", () => {
    expect(
      connectionSourceTypesForResponse({
        ...response,
        source_types: ["congressional_budget_justification"],
        connections: [connection],
      })
    ).toEqual(["congressional_budget_justification"]);
    expect(
      connectionSourceTypesForResponse({
        ...response,
        connections: [connection, aiConnection, cbjConnection],
      })
    ).toEqual([
      "strategic_plan",
      "ai_use_case_inventory",
      "congressional_budget_justification",
    ]);
  });

  it("gives each connected target its own row and rolls up objective summaries", () => {
    const rollups = buildConnectionRollups([
      connection,
      {
        ...connection,
        id: 502,
        anchor_objective: { id: 22, number: "2.10", title: "Expand recovery" },
      },
      {
        ...connection,
        id: 503,
        anchor_goal: { id: 10, number: "Chapter 10", title: "Sustain progress" },
        anchor_objective: { id: 101, number: "10.1", title: "Maintain capacity" },
      },
      {
        ...connection,
        id: 504,
        source_plan: {
          ...connection.source_plan!,
          id: 89,
          title: "Evidence Strategy",
        },
      },
      {
        ...connection,
        id: 505,
        summary: "A different connection title",
        target: {
          ...connection.target,
          id: 8803,
          title: "A different connected target",
        },
      },
    ]);

    expect(rollups).toHaveLength(3);
    expect(rollups[0].connections.map((item) => item.id)).toEqual([501, 502, 503]);
    expect(rollups[0].connection.summary).toBe(connection.summary);
    expect(rollups[0].goalCount).toBe(2);
    expect(rollups[0].objectiveCount).toBe(3);
    expect(rollups[1].sourceLabel).toBe("Evidence Strategy");
    expect(rollups[2].connection.target.title).toBe("A different connected target");
  });

  it("summarizes connections, unique source plans, and objective coverage", () => {
    const summary = buildConnectionsSummary([
      connection,
      { ...connection, id: 502, connection_type: "explicit_alignment" },
      {
        ...connection,
        id: 503,
        source_plan: {
          ...connection.source_plan!,
          id: 89,
          title: "Evidence Strategy",
        },
        connection_type: "joint_evidence_exchange",
      },
    ], goals);

    expect(summary.total).toBe(3);
    expect(summary.sourceCount).toBe(2);
    expect(summary.connectedObjectiveCount).toBe(1);
    expect(summary.objectiveCount).toBe(3);
    expect(summary.objectiveCoverage).toBe(33);
    expect(connectionTypeLabel("joint_evidence_exchange")).toBe("Joint evidence exchange");

    const filteredSummary = buildConnectionsSummary([connection], goals, {
      objectiveId: 21,
    });
    expect(filteredSummary.objectiveCount).toBe(1);
    expect(filteredSummary.objectiveCoverage).toBe(100);

    const inventorySummary = buildConnectionsSummary(
      [
        aiConnection,
        {
          ...aiConnection,
          connection_key: "ai-use-case:department-of-justice:doj-0999",
          target: {
            ...aiConnection.target,
            id: "individual:department-of-justice:doj-0999",
            key: "individual:department-of-justice:doj-0999",
          },
          source: {
            ...aiConnection.source!,
            key: "ai_use_case:individual:department-of-justice:doj-0999",
          },
        },
      ],
      goals
    );
    expect(inventorySummary.sourceCount).toBe(1);
  });

  it("renders Source and Connection as one accessible button per result", () => {
    const html = renderToStaticMarkup(
      <ConnectionsDashboard goals={goals} response={response} query="" />
    );
    const tableHeaderStart = html.indexOf("hidden gap-x-6");
    const connectionHeader = html.indexOf(">Connection</span>", tableHeaderStart);
    const sourceHeader = html.indexOf(">Source</span>", tableHeaderStart);

    expect(html).toContain(">Source<");
    expect(html).toContain(">Connection<");
    expect(tableHeaderStart).toBeGreaterThan(-1);
    expect(sourceHeader).toBeGreaterThan(tableHeaderStart);
    expect(sourceHeader).toBeLessThan(connectionHeader);
    expect(html).toContain(
      "sm:[grid-template-columns:minmax(10rem,18rem)_minmax(0,1fr)]"
    );
    expect(html).toContain(
      'aria-label="Open connection from FY 2026–2030 Housing Strategy: Stable housing supports prevention and recovery"'
    );
    expect(html).toContain('aria-label="Connection summary"');
    expect(html).toContain(">Connections<");
    expect(html).toContain(">Sources<");
    expect(html).toContain(">Strategy Coverage<");
    expect(html).toContain(">33%<");
    expect(html).not.toContain("min-h-32");
    expect(html).not.toContain(">Types<");
    expect(html).toContain("As of July 31, 2026");
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain("published connection");
    expect(html).toContain("Stable housing supports prevention and recovery");
    expect(html).toContain(
      'class="block max-w-xl text-[15px] font-medium leading-5 text-foreground decoration-1 underline-offset-4 group-hover/connection:underline"'
    );
    expect(html).toContain(
      'aria-hidden="true" class="absolute -bottom-3 -left-3 -top-3 hidden w-px bg-border/60 sm:block"'
    );
    expect(html).toContain(
      'class="-mt-0.5 block truncate text-xs leading-5 text-muted-foreground"'
    );
    expect(html).not.toContain("hover:bg-background/70");
    expect(html).not.toContain("High confidence");
    expect(html).not.toContain("text-foreground/65");
    expect(html).toContain("Prevent harms");
    expect(html).not.toContain("Expand recovery");
    expect(html).not.toContain("Maintain capacity");
    expect(html).toContain("--plan-profile-sticky-offset, 110px");
    expect(html).not.toContain("top-[73px]");
  });

  it("shows one empty state and no folders when a search has no row match", () => {
    const html = renderToStaticMarkup(
      <ConnectionsDashboard goals={goals} response={response} query="maritime" />
    );

    expect(html).not.toContain("Prevent harms");
    expect(html).not.toContain("Expand recovery");
    expect(html).not.toContain("Maintain capacity");
    expect(html.match(/No connections match the current filters\./g)).toHaveLength(1);
    expect(html).toContain('role="status"');
  });

  it("shows a plan-level empty state when no connections are published", () => {
    const html = renderToStaticMarkup(
      <ConnectionsDashboard
        goals={goals}
        response={{ ...response, total: 0, connections: [] }}
        query=""
      />
    );

    expect(html).toContain("No published connections for this plan.");
    expect(html).not.toContain("Prevent harms");
  });
});

describe("ConnectionDetailContent", () => {
  it("shows two analyst sections, source key quotes, and the target jump", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Sheet open>
          <ConnectionDetailContent detail={connection} />
        </Sheet>
      </MemoryRouter>
    );

    expect(html).toContain('data-preview-field-stack="true"');
    expect(html.match(/data-preview-field-card="true"/g)).toHaveLength(2);
    expect(html).toContain('data-preview-field-label="Analysis"');
    expect(html).toContain('data-preview-field-label="Opportunities"');
    expect(html).toContain(
      'class="font-cond text-sm font-semibold uppercase leading-5 tracking-[0.02em] text-muted-foreground"'
    );
    expect(html.match(/<li/g)).toHaveLength(6);
    expect(html.match(/data-connection-profile-bullet="true"/g)).toHaveLength(6);
    expect(html.match(/▶/g)).toHaveLength(6);
    expect(html).toContain('class="shrink-0 text-[10px] leading-[23px]"');
    expect(html).toContain(
      'px-3 pb-[22px] pt-4 text-[15px] leading-[23px] text-foreground'
    );
    expect(html).toContain('class="flex flex-col gap-2.5 px-4"');
    expect(html).toContain("Housing stability is a documented protective factor.");
    expect(html).toContain(
      "How could the teams test whether the connection changes a delivery decision?"
    );
    expect(html).not.toContain("Potential Actions");
    expect(html).not.toContain("Generation and review provenance");
    expect(html).not.toContain("Scores");
    expect(html).not.toContain("Strategy evidence");
    expect(html).not.toContain("Evidence is bilateral.");
    expect(html).toContain('data-connection-evidence-table="true"');
    expect(html).toContain("From FY 2026–2030 Housing Strategy");
    expect(html).not.toContain("Key Quote");
    expect(html).not.toContain(">Element<");
    expect(html).toContain("Objective 3.1:");
    expect(html).toContain("Improve housing stability");
    expect(html).toContain(
      'title="Objective 3.1: Improve housing stability"'
    );
    expect(html).toContain(
      "Coordinate housing stability services with prevention partners."
    );
    expect(html).toContain('href="/extraction/88?view=text#objective-8802"');
    expect(html.match(/data-connection-profile-link="client"/g)).toHaveLength(2);
    expect(html).toContain("p. 15");
    expect(html).toContain('aria-label="Open source PDF on page 15"');
    expect(html).toContain("font-serif");
    expect(html).toContain("underline-offset-4");
    expect(html).not.toContain("Strengthen protective factors in communities.");
    expect(html).toContain('href="/extraction/88?view=text#objective-8802"');
    expect(html).toContain("Go to connection");
    expect(html).toContain("lucide-arrow-right");
    expect(html).not.toContain("lucide-external-link");
    expect(html).toContain("data-connection-source-banner");
    expect(html).toContain(
      'aria-label="FY 2026–2030 Housing Strategy · Objective · Improve housing stability"'
    );
    expect(html).toContain("whitespace-nowrap");
    expect(html).toContain('class="block truncate"');
    expect(
      html.match(
        /class="relative -top-px mx-2 inline-block size-1 rounded-full bg-foreground align-middle"/g
      )
    ).toHaveLength(2);
    expect(html).not.toContain("Shared Capability Or Data");
    expect(html).not.toContain("High confidence");
    expect(html).not.toContain("Strategic Plans");
  });

  it("uses product language for strategic plan elements in the source banner", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Sheet open>
          <ConnectionDetailContent
            detail={{
              ...connection,
              target: {
                ...connection.target,
                type: "strategic_plan_element",
                title: "Support recovery communities",
              },
            }}
          />
        </Sheet>
      </MemoryRouter>
    );

    expect(html).toContain(
      'aria-label="FY 2026–2030 Housing Strategy · Subgoal · Support recovery communities"'
    );
  });

  it("renders AI inventory evidence as external quotes without a page column", () => {
    const html = renderToStaticMarkup(
      <Sheet open>
        <ConnectionDetailContent detail={aiConnection} />
      </Sheet>
    );

    expect(html).toContain("DOJ FY 2025 AI Use Case Inventory");
    expect(html).toContain(
      'title="Litigation record synthesis: Problem addressed"'
    );
    expect(html).toContain(
      'title="Litigation record synthesis: Expected benefits"'
    );
    expect(html).toContain(
      'title="Litigation record synthesis: System outputs"'
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
    expect(html).toContain("lucide-external-link");
    expect(html).toContain("lucide-external-link h-4 w-4");
    expect(html).not.toContain(">Page<");
    expect(html).not.toContain("p. 15");
    expect(html).toContain(
      "DOJ reports a deployed system that synthesizes records and identifies duplicate claims."
    );
    expect(html).toContain("Which lessons from DOJ&#x27;s implementation could inform a limited pilot?");
    expect(html).not.toContain("AI Use Case Inventories");
  });

  it("renders CBJ connections as evidence-backed requests with PDF citations", () => {
    const html = renderToStaticMarkup(
      <Sheet open>
        <ConnectionDetailContent detail={cbjConnection} />
      </Sheet>
    );

    expect(html).not.toContain("Congressional Budget Justifications");
    expect(html).toContain(
      "Treasury FY 2027 Congressional Budget Justification"
    );
    expect(html).toContain("Budget line item");
    expect(html).toContain("A budget request does not establish that the resources were enacted or deployed.");
    expect(html).toContain("The request expands analysis of financial intelligence across agencies.");
    expect(html).toContain("p. 44");
    expect(html).toContain('aria-label="Open source PDF on page 44"');
  });
});
