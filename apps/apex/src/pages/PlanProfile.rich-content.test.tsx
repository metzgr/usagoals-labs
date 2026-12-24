import { renderToStaticMarkup } from "react-dom/server";
import { act, create } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";

import type {
  Document,
  Goal,
  Measure,
  Objective,
  PlanElementStakeholderRelation,
  Stakeholder,
  StrategicPlanElement,
} from "@/api/client";
import { buildGoalHierarchy } from "@/lib/goal-hierarchy";

vi.mock("@/components/CitationDialog", () => ({
  CitationDialog: () => null,
}));

import {
  AttachedGoalOutlineRows,
  buildPlanSummaryContent,
  ElementArticle,
  GoalArticle,
  effectivePlanProfileTab,
  isLegacyCbjPlanProfileView,
  legacyCbjPlanProfilePatch,
  objectiveOutlineMetadataKinds,
  ObjectiveArticle,
  planProfileTabsFor,
  PlanArticle,
  selectionFromHash,
  TreasuryHierarchy,
} from "./PlanProfile";

function element(
  id: number,
  type: string,
  textValue: string,
  overrides: Partial<StrategicPlanElement> = {}
): StrategicPlanElement {
  return {
    id,
    document_id: 1622,
    element_type: type,
    title: textValue.split(". ")[0],
    text_value: textValue,
    source_page: 22,
    source_heading: type.replace(/_/g, " "),
    ...overrides,
  };
}

function measure(id: number, name: string): Measure {
  return { id, name };
}

type PlanArticleOrgEntry =
  Parameters<typeof PlanArticle>[0]["orgIndex"] extends Map<string, infer Entry>
    ? Entry
    : never;

describe("PlanProfile rich content integration", () => {
  it("bolds action-item titles only when they introduce a supporting paragraph", () => {
    const withParagraph = element(901, "sub_objective", "Coordinate bilateral enforcement", {
      title: "Coordinate bilateral enforcement",
      number: "1.",
      description: "Agencies will coordinate implementation with international partners.",
    });
    const withoutParagraph = element(902, "sub_objective", "Expand trusted trade programs", {
      title: "Expand trusted trade programs",
      number: "2.",
    });
    const goal: Goal = {
      id: 90,
      number: "1",
      title: "Disrupt illicit supply chains",
      objectives: [],
      plan_elements: [withParagraph, withoutParagraph],
    };
    const html = renderToStaticMarkup(
      <GoalArticle
        goal={goal}
        hierarchy={buildGoalHierarchy([goal])}
        onSelect={() => undefined}
      />
    );

    expect(html).toMatch(
      /class="[^"]*font-semibold[^"]*" data-has-supporting-paragraph="true"[^>]*>Coordinate bilateral enforcement/
    );
    expect(html).toContain(
      "Agencies will coordinate implementation with international partners."
    );
    expect(html).toMatch(
      /class="[^"]*font-normal[^"]*" data-has-supporting-paragraph="false"[^>]*>Expand trusted trade programs/
    );
  });

  it("orders and gates Connections by published run rather than row availability", () => {
    expect(
      planProfileTabsFor({
        hasDashboard: true,
        connectionRunId: 9,
        hasWins: true,
      }).map((tab) => tab.label)
    ).toEqual(["Narrative", "Measures", "Connections", "Wins"]);
    expect(
      planProfileTabsFor({
        hasDashboard: false,
        connectionRunId: null,
        hasWins: false,
      }).map((tab) => tab.label)
    ).toEqual(["Narrative"]);
    expect(
      effectivePlanProfileTab({
        activeTab: "connections",
        hasDashboard: false,
        connectionRunId: null,
        hasWins: false,
      })
    ).toBe("text");
    expect(
      effectivePlanProfileTab({
        activeTab: "connections",
        hasDashboard: false,
        connectionRunId: 9,
        hasWins: false,
      })
    ).toBe("connections");
    expect(
      planProfileTabsFor({
        hasDashboard: true,
        connectionRunId: 9,
        hasWins: true,
      }).map((tab) => tab.label)
    ).not.toContain("CBJ");
    expect(isLegacyCbjPlanProfileView(" CBJ ")).toBe(true);
    expect(isLegacyCbjPlanProfileView("connections")).toBe(false);
    expect(legacyCbjPlanProfilePatch("cbj")).toEqual({
      view: "connections",
      tab: null,
      source: "congressional_budget_justification",
      detail: null,
    });
  });

  it("limits objective tree metadata to two items and prioritizes subgoals and indicators", () => {
    expect(
      objectiveOutlineMetadataKinds({
        subgoalCount: 2,
        strategyCount: 3,
        indicatorCount: 0,
      })
    ).toEqual(["subgoals", "strategies"]);
    expect(
      objectiveOutlineMetadataKinds({
        subgoalCount: 5,
        strategyCount: 10,
        indicatorCount: 9,
      })
    ).toEqual(["subgoals", "indicators"]);
    expect(
      objectiveOutlineMetadataKinds({
        subgoalCount: 0,
        strategyCount: 4,
        indicatorCount: 2,
      })
    ).toEqual(["strategies", "indicators"]);
  });

  it("labels objective metadata as goals while retaining subgoal semantics", () => {
    const objective: Objective = {
      id: 11,
      goal_id: 1,
      number: "1.1",
      title: "Deliver accessible services",
      measures: [],
      plan_elements: [
        element(12, "subgoal", "Increase nationwide access.", {
          agency_label: "Performance Goal",
        }),
      ],
    };
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Serve the public",
      objectives: [objective],
    };

    const html = renderToStaticMarkup(
      <GoalArticle
        goal={goal}
        hierarchy={buildGoalHierarchy([goal])}
        onSelect={() => undefined}
      />
    );

    expect(html).toContain(">1 goal<");
    expect(html).not.toContain(">1 subgoal<");
  });

  it("counts objective-attached Goal records in objective goal metadata", () => {
    const objective: Objective = {
      id: 11,
      goal_id: 1,
      number: "1.1",
      title: "Deliver accessible services",
      measures: [],
      plan_elements: [],
    };
    const root: Goal = {
      id: 1,
      number: "1",
      title: "Serve the public",
      objectives: [objective],
    };
    const attached: Goal = {
      id: 2,
      number: "APG 1",
      title: "Improve customer experience",
      alias: "Agency Priority Goal",
      parent_objective_id: objective.id,
      objectives: [],
    };

    const html = renderToStaticMarkup(
      <GoalArticle
        goal={root}
        hierarchy={buildGoalHierarchy([root, attached])}
        onSelect={() => undefined}
      />
    );

    expect(html).toContain(">1 goal<");
    expect(html).not.toContain(attached.title);
  });

  it("renders an attached APG as an unlabeled tree row with an optional rail", () => {
    const agencyPriorityGoal: Goal = {
      id: 2,
      number: "APG 1",
      title: "Improve customer experience",
      goal_kind: "agency_priority_goal",
      alias: "Agency Priority Goal",
      parent_objective_id: 11,
      objectives: [],
      measures: [measure(20, "Customer experience measure")],
    };
    const hierarchy = buildGoalHierarchy([agencyPriorityGoal]);

    const html = renderToStaticMarkup(
      <AttachedGoalOutlineRows
        goals={[agencyPriorityGoal]}
        hierarchy={hierarchy}
        showRail
        onSelect={() => undefined}
      />
    );

    expect(html).toContain(agencyPriorityGoal.title);
    expect(html).not.toContain("Agency Priority Goal");
    expect(html).toContain('class="relative mt-2 space-y-1 border-l pl-1"');
    expect(html).not.toContain("border-t border-border");

    const detailHtml = renderToStaticMarkup(
      <GoalArticle
        goal={agencyPriorityGoal}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );
    expect(detailHtml).toContain(">Agency Priority Goal 1</div>");
    expect(detailHtml).not.toContain("Agency Priority Goal APG 1");
  });

  it("reveals goal-owned APGs from the parent goal's subgoals metadata", () => {
    const rootGoal: Goal = {
      id: 1,
      number: "1",
      title: "Deliver trusted service",
      objectives: [],
    };
    const attachedGoals: Goal[] = [
      {
        id: 4,
        number: "APG 3",
        sequence: 3,
        title: "Improve disability decisions",
        goal_kind: "agency_priority_goal",
        alias: "Agency Priority Goal",
        parent_goal_id: rootGoal.id,
        objectives: [],
      },
      {
        id: 2,
        number: "APG 1",
        sequence: 1,
        title: "Improve customer service",
        goal_kind: "agency_priority_goal",
        alias: "Agency Priority Goal",
        parent_goal_id: rootGoal.id,
        objectives: [],
      },
      {
        id: 3,
        number: "APG 2",
        sequence: 2,
        title: "Protect program integrity",
        goal_kind: "agency_priority_goal",
        alias: "Agency Priority Goal",
        parent_goal_id: rootGoal.id,
        objectives: [],
      },
    ];
    const hierarchy = buildGoalHierarchy([rootGoal, ...attachedGoals]);
    const renderer = create(
      <TreasuryHierarchy
        visibleGoalData={[
          {
            goal: rootGoal,
            filteredObjectives: [],
            includeGoal: true,
          },
        ]}
        filtersActive={false}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );

    const initialMarkup = JSON.stringify(renderer.toJSON());
    expect(initialMarkup).toContain("subgoals");
    for (const goal of attachedGoals) expect(initialMarkup).not.toContain(goal.title);

    const toggle = renderer.root.findAllByType("button").find(
      (button) =>
        button.props["aria-expanded"] === false &&
        button.findAllByType("span").some(
          (span) => span.children.map(String).join("") === "3 subgoals"
        )
    );
    expect(toggle).toBeDefined();

    act(() => toggle?.props.onClick());

    const expandedMarkup = JSON.stringify(renderer.toJSON());
    const orderedTitles = [...attachedGoals]
      .sort((left, right) => (left.sequence ?? 0) - (right.sequence ?? 0))
      .map((goal) => goal.title);
    for (const title of orderedTitles) expect(expandedMarkup).toContain(title);
    expect(expandedMarkup.indexOf(orderedTitles[0])).toBeLessThan(
      expandedMarkup.indexOf(orderedTitles[1])
    );
    expect(expandedMarkup.indexOf(orderedTitles[1])).toBeLessThan(
      expandedMarkup.indexOf(orderedTitles[2])
    );
    expect(
      renderer.root.findAllByType("button").some(
        (button) => button.props["aria-expanded"] === true
      )
    ).toBe(true);

    act(() => renderer.unmount());
  });

  it("reports DOL-shaped hierarchy stats as 3 goals and 25 subgoals", () => {
    const performanceGoals = Array.from({ length: 22 }, (_, index) =>
      element(100 + index, "subgoal", `Performance goal ${index + 1}.`, {
        agency_label: "Performance Goal",
        sequence: index + 1,
      })
    );
    const objective: Objective = {
      id: 11,
      goal_id: 1,
      number: "1.1",
      title: "Strengthen the American workforce",
      measures: [],
      plan_elements: performanceGoals,
    };
    const rootGoals: Goal[] = [
      {
        id: 1,
        number: "1",
        title: "Making America Skilled Again",
        objectives: [objective],
      },
      {
        id: 2,
        number: "2",
        title: "Protecting American Workers",
        objectives: [],
      },
      {
        id: 3,
        number: "3",
        title: "Putting American Workers First",
        objectives: [],
      },
    ];
    const agencyPriorityGoals: Goal[] = performanceGoals.slice(0, 3).map(
      (performanceGoal, index) => ({
        id: 10 + index,
        number: `APG ${index + 1}`,
        title: `Agency priority goal ${index + 1}`,
        alias: "Agency Priority Goal",
        parent_plan_element_id: performanceGoal.id,
        objectives: [],
      })
    );
    const goals = [...rootGoals, ...agencyPriorityGoals];
    const hierarchy = buildGoalHierarchy(goals);
    const document: Document = {
      id: 1622,
      title: "DOL FY 2026-2030 Strategic Plan",
      standardized_title: "DOL FY 2026-2030 Strategic Plan",
      agency_name: "U.S. Department of Labor",
      agency_abbreviation: "DOL",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      values: ["Integrity: Captured value remains available in the data."],
      status: "processed",
      file_path: "uploads/dol.pdf",
    };

    const html = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={goals}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[]}
        orgIndex={new Map()}
        onSelect={() => undefined}
      />
    );

    expect(html).toMatch(/>Goals<\/dt><dd[^>]*>3<\/dd>/);
    expect(html).toMatch(/>Objectives<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).toMatch(/>Subgoals<\/dt><dd[^>]*>25<\/dd>/);
    expect(html.indexOf(">Goals</dt>")).toBeLessThan(
      html.indexOf(">Objectives</dt>")
    );
    expect(html.indexOf(">Objectives</dt>")).toBeLessThan(
      html.indexOf(">Subgoals</dt>")
    );
    expect(html).toContain(
      "decoration-1 underline-offset-4 hover:underline"
    );
    expect(html).not.toContain("Agency priority goal 1");
    expect(html).not.toContain("Captured value remains available in the data.");
  });

  it("standardizes the plan landing stat label as Measures", () => {
    const indicator: Measure = {
      id: 20,
      name: "Timely case resolution",
      agency_label: "Performance Indicator",
      source_heading: "Performance Indicators",
    };
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Serve the public",
      objectives: [
        {
          id: 11,
          goal_id: 1,
          number: "1.1",
          title: "Deliver timely decisions",
          measures: [indicator],
          plan_elements: [],
        },
      ],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const document: Document = {
      id: 9001,
      title: "Agency Strategic Plan",
      standardized_title: "Agency Strategic Plan",
      agency_name: "Federal Agency",
      agency_abbreviation: "AGENCY",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/agency-plan.pdf",
    };

    const html = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[]}
        orgIndex={new Map()}
        onSelect={() => undefined}
      />
    );

    expect(html).toMatch(/>Measures<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).not.toContain(">Indicators</dt>");
  });

  it("uses organization copy and limits Treasury's chart to positively federal entries", () => {
    const documentElement = element(
      900,
      "critical_initiative",
      "Shared Treasury initiative.",
      { document_id: 1624 }
    );
    const stakeholderRelation = (
      id: number,
      stakeholder: Stakeholder,
      role: string
    ): PlanElementStakeholderRelation => ({
      id,
      document_id: 1624,
      strategic_plan_element_id: documentElement.id,
      stakeholder_id: stakeholder.id,
      role,
      stakeholder,
    });
    const orgEntry = (
      key: string,
      stakeholder: Stakeholder,
      relation: PlanElementStakeholderRelation
    ): PlanArticleOrgEntry => ({
      key,
      displayName: stakeholder.abbreviation || stakeholder.name,
      fullName: stakeholder.name,
      abbreviation: stakeholder.abbreviation,
      stakeholder,
      relations: [relation],
      refs: [
        {
          refKey: `element-${documentElement.id}`,
          kind: "Initiative",
          title: documentElement.title || "",
          documentId: 1624,
          selection: { type: "element", element: documentElement },
        },
      ],
      childKeys: [],
    });

    const internal = {
      id: 1,
      name: "Internal Revenue Service",
      abbreviation: "IRS",
      stakeholder_type: "organization",
    };
    const agencyPartner = {
      id: 2,
      name: "Department of Agriculture",
      abbreviation: "USDA",
      stakeholder_type: "organization",
      agency_id: 6,
    };
    const privatePartner = {
      id: 3,
      name: "Financial Institutions",
      stakeholder_type: "organization",
    };
    const orgIndex = new Map<string, PlanArticleOrgEntry>([
      [
        "irs",
        orgEntry(
          "irs",
          internal,
          stakeholderRelation(1, internal, "support")
        ),
      ],
      [
        "usda",
        orgEntry(
          "usda",
          agencyPartner,
          stakeholderRelation(2, agencyPartner, "external_partner")
        ),
      ],
      [
        "financial institutions",
        orgEntry(
          "financial institutions",
          privatePartner,
          stakeholderRelation(3, privatePartner, "external_partner")
        ),
      ],
    ]);
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Strengthen economic security",
      objectives: [],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const document: Document = {
      id: 1624,
      title: "TREAS FY 2026-2030 Strategic Plan",
      standardized_title: "TREAS FY 2026-2030 Strategic Plan",
      agency_name: "U.S. Department of the Treasury",
      agency_abbreviation: "TREAS",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/treasury.pdf",
    };

    const treasuryHtml = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[documentElement]}
        orgIndex={orgIndex}
        onSelect={() => undefined}
      />
    );
    const otherAgencyHtml = renderToStaticMarkup(
      <PlanArticle
        document={{
          ...document,
          id: 1610,
          agency_name: "Selective Service System",
          agency_abbreviation: "SSS",
        }}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[documentElement]}
        orgIndex={orgIndex}
        onSelect={() => undefined}
      />
    );

    expect(treasuryHtml).toMatch(
      /<span[^>]*>2<\/span> organizations involved in/
    );
    expect(treasuryHtml).toMatch(/<span[^>]*>1<\/span> major element/);
    expect(treasuryHtml).not.toContain("stakeholders mentioned in");
    expect(treasuryHtml).toContain(">Organizations</h2>");
    expect(treasuryHtml).not.toContain(">Stakeholders</h2>");
    expect(otherAgencyHtml).toMatch(
      /<span[^>]*>3<\/span> organizations involved in/
    );
  });

  it("hides roster-only stakeholder controls when no plan content is connected", () => {
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Serve the public",
      objectives: [],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const narrative = element(500, "narrative_section", "Commissioner Message", {
      title: "Commissioner Message",
      agency_label: "Commissioner Message",
      description: "A source-declared plan introduction.",
    });
    const stakeholder: Stakeholder = {
      id: 9,
      name: "Members of Congress",
      stakeholder_type: "organization",
    };
    const rosterRelation: PlanElementStakeholderRelation = {
      id: 91,
      document_id: 1700,
      stakeholder_id: stakeholder.id,
      role: "external_partner",
      stakeholder,
    };
    const rosterOnlyEntry: PlanArticleOrgEntry = {
      key: "members of congress",
      displayName: stakeholder.name,
      fullName: stakeholder.name,
      stakeholder,
      relations: [rosterRelation],
      refs: [],
      rosterRelation,
      childKeys: [],
    };
    const document: Document = {
      id: 1700,
      title: "Example strategic plan",
      standardized_title: "Example strategic plan",
      agency_name: "Example Agency",
      agency_abbreviation: "EA",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/example.pdf",
    };

    const html = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[narrative]}
        orgIndex={new Map([[rosterOnlyEntry.key, rosterOnlyEntry]])}
        onSelect={() => undefined}
      />
    );

    expect(html).not.toContain("data-pill");
    expect(html).not.toContain("organizations involved in");
    expect(html).not.toContain("Organizations sized by number of related plan elements");
    expect(html).not.toContain(">Organizations</h2>");
    expect(html).toContain("Commissioner Message");
  });

  it("suppresses plan narrative sections only for SSA", () => {
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Deliver services",
      objectives: [],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const initiative = element(600, "critical_initiative", "Modernize service delivery.");
    const narrative = element(601, "narrative_section", "Commissioner Message", {
      title: "Commissioner Message",
      agency_label: "Commissioner Message",
      description: "The complete source introduction remains addressable.",
    });
    const stakeholder: Stakeholder = {
      id: 10,
      name: "Service Partners",
      stakeholder_type: "organization",
    };
    const relation: PlanElementStakeholderRelation = {
      id: 101,
      document_id: 1651,
      strategic_plan_element_id: initiative.id,
      stakeholder_id: stakeholder.id,
      role: "external_partner",
      stakeholder,
    };
    const connectedEntry: PlanArticleOrgEntry = {
      key: "service partners",
      displayName: stakeholder.name,
      fullName: stakeholder.name,
      stakeholder,
      relations: [relation],
      refs: [
        {
          refKey: `element-${initiative.id}`,
          kind: "Initiative",
          title: initiative.title || "",
          documentId: 1651,
          selection: { type: "element", element: initiative },
        },
      ],
      childKeys: [],
    };
    const ssaDocument: Document = {
      id: 1651,
      title: "SSA Agency Strategic Plan Fiscal Years 2026-2030",
      standardized_title: "SSA Agency Strategic Plan Fiscal Years 2026-2030",
      agency_name: "Social Security Administration",
      agency_abbreviation: "SSA",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/ssa.pdf",
    };
    const renderPlan = (document: Document) =>
      renderToStaticMarkup(
        <PlanArticle
          document={document}
          goals={[goal]}
          rootGoals={hierarchy.rootGoals}
          hierarchy={hierarchy}
          documentElements={[initiative, narrative]}
          orgIndex={new Map([[connectedEntry.key, connectedEntry]])}
          onSelect={() => undefined}
        />
      );

    const ssaHtml = renderPlan(ssaDocument);
    const otherAgencyHtml = renderPlan({
      ...ssaDocument,
      id: 1701,
      agency_name: "Example Agency",
      agency_abbreviation: "EA",
    });

    expect(ssaHtml).toContain("data-pill");
    expect(ssaHtml).toContain("organization involved in");
    expect(ssaHtml).not.toContain("Commissioner Message");
    expect(ssaHtml).not.toContain("complete source introduction");
    expect(otherAgencyHtml).toContain("Commissioner Message");
    expect(otherAgencyHtml).toContain("complete source introduction");
  });

  it("renders an inline numbered vision as a semantic ordered list", () => {
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Resolve cases fairly and promptly",
      objectives: [],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const document: Document = {
      id: 1609,
      title: "OSHRC FY 2026-2030 Strategic Plan",
      standardized_title: "OSHRC FY 2026-2030 Strategic Plan",
      agency_name: "Occupational Safety and Health Review Commission",
      agency_abbreviation: "OSHRC",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/oshrc.pdf",
      vision:
        "The Review Commission strives to be: " +
        "1. Objective and fair. " +
        "2. Prompt and professional. " +
        "3. A model federal agency. " +
        "4. An agency that values teamwork.",
    };

    const html = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[]}
        orgIndex={new Map()}
        onSelect={() => undefined}
      />
    );

    expect(html).toContain("<p>The Review Commission strives to be:</p>");
    expect(html).toContain("data-numbered-statement");
    expect(html.match(/<li class=\"pl-1\">/g)).toHaveLength(4);
  });

  it("uses regular-weight title links and keeps document-element detail off the landing page", () => {
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Resolve cases fairly and promptly",
      objectives: [],
    };
    const hierarchy = buildGoalHierarchy([goal]);
    const document: Document = {
      id: 1609,
      title: "OSHRC FY 2026-2030 Strategic Plan",
      standardized_title: "OSHRC FY 2026-2030 Strategic Plan",
      agency_name: "Occupational Safety and Health Review Commission",
      agency_abbreviation: "OSHRC",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/oshrc.pdf",
    };
    const strategy = element(
      30,
      "sub_objective",
      "Focus on reducing the average age of pending cases.",
      { category: "Commission-review level" }
    );
    const consultation = element(
      31,
      "narrative_section",
      "Consultation Planning Process.",
      {
        title: "Consultation Planning Process",
        agency_label: "Consultation Planning Process",
        source_heading: "Consultation Planning Process",
        description: "The agency relied on case-processing data while developing the plan.",
        children: [
          element(36, "sub_objective", "Second evaluation activity.", {
            parent_element_id: 31,
            sequence: 2,
            description: "The complete second activity remains in its detail.",
          }),
          element(35, "sub_objective", "First evaluation activity.", {
            parent_element_id: 31,
            sequence: 1,
            description: "The complete first activity remains in its detail.",
          }),
          element(37, "policy_alignment", "Retired derived alignment.", {
            parent_element_id: 31,
            sequence: 3,
          }),
        ],
      }
    );
    const stewardshipGoal = element(33, "subgoal", "Strengthen agency stewardship.", {
      title: "Strengthen agency stewardship",
      description:
        "The agency will modernize internal operations and safeguard public resources.",
    });
    const externalFactor = element(32, "external_factor", "OSHA Enforcement.", {
      title: "OSHA Enforcement",
      description:
        "Inspection volume and case complexity can materially affect the agency workload.",
    });
    const policyAlignment = element(
      34,
      "policy_alignment",
      "Narrative shown in Why It Matters",
      { agency_label: "Policy Alignment" }
    );

    const html = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[
          strategy,
          consultation,
          stewardshipGoal,
          externalFactor,
          policyAlignment,
        ]}
        orgIndex={new Map()}
        onSelect={() => undefined}
      />
    );

    expect(html).toMatch(
      /data-element-type="sub_objective" class="text-left font-normal/
    );
    expect(html).toContain('data-element-type="narrative_section"');
    expect(html.match(/>Consultation Planning Process</g)).toHaveLength(1);
    expect(html.indexOf("First evaluation activity")).toBeLessThan(
      html.indexOf("Second evaluation activity")
    );
    expect(html).not.toContain("complete first activity");
    expect(html).not.toContain("Retired derived alignment");
    expect(html).toMatch(
      /data-element-type="external_factor" class="text-left font-normal/
    );
    expect(html).not.toContain(
      "The agency relied on case-processing data while developing the plan."
    );
    expect(html).toContain("Strengthen agency stewardship");
    expect(html).not.toContain(
      "The agency will modernize internal operations and safeguard public resources."
    );
    expect(html).not.toContain(
      "Inspection volume and case complexity can materially affect the agency workload."
    );
    expect(html).not.toContain("Narrative shown in Why It Matters");
    expect(html).not.toContain("Policy Alignments");
  });

  it("renders source-labeled narrative sections and ordered title-only item links at every owner level", () => {
    const makeSection = (
      id: number,
      header: string,
      owner: Partial<StrategicPlanElement> = {}
    ) =>
      element(id, "narrative_section", header, {
        agency_label: header,
        source_heading: header,
        title: header,
        description: `${header} parent detail prose stays off the landing page.`,
        children: [
          element(id + 2, "narrative_item", `${header} second item.`, {
            parent_element_id: id,
            sequence: 2,
            description: `${header} second item full source paragraph.`,
          }),
          element(id + 1, "narrative_item", `${header} first item.`, {
            parent_element_id: id,
            sequence: 1,
            description: `${header} first item full source paragraph.`,
          }),
          element(id + 3, "policy_alignment", "Retired derived alignment.", {
            parent_element_id: id,
            sequence: 3,
          }),
        ],
        ...owner,
      });

    const objectiveSection = makeSection(300, "Objective Alignment", {
      goal_id: 1,
      objective_id: 10,
    });
    const objective: Objective = {
      id: 10,
      goal_id: 1,
      number: "1.1",
      title: "Deliver the objective",
      measures: [],
      plan_elements: [objectiveSection],
    };
    const goalSection = makeSection(200, "Goal Alignment", { goal_id: 1 });
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Deliver the mission",
      plan_elements: [goalSection],
      objectives: [objective],
    };
    const planSection = makeSection(100, "Alignment");
    const childlessPlanSection = element(
      600,
      "narrative_section",
      "Other Measurements",
      {
        agency_label: "Other Measurements",
        source_heading: "Other Measurements",
        title: "Other Measurements",
        description:
          "The agency publishes additional performance information on its public website monthly.",
        children: [],
      }
    );
    const hierarchy = buildGoalHierarchy([goal]);
    const document: Document = {
      id: 1622,
      title: "Source-structured plan",
      standardized_title: "Source-structured plan",
      agency_name: "Example Agency",
      agency_abbreviation: "EA",
      document_type: "strategic_plan",
      fiscal_year: "2026-2030",
      status: "processed",
      file_path: "uploads/example.pdf",
    };

    const planHtml = renderToStaticMarkup(
      <PlanArticle
        document={document}
        goals={[goal]}
        rootGoals={hierarchy.rootGoals}
        hierarchy={hierarchy}
        documentElements={[planSection, childlessPlanSection]}
        orgIndex={new Map()}
        onSelect={() => undefined}
      />
    );
    const goalHtml = renderToStaticMarkup(
      <GoalArticle
        goal={goal}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );
    const objectiveHtml = renderToStaticMarkup(
      <ObjectiveArticle
        goal={goal}
        objective={objective}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );
    const nestedSection = makeSection(500, "Alignment with Administration", {
      parent_element_id: 499,
    });
    const performanceGoal = element(
      499,
      "subgoal",
      "Improve program administration.",
      {
        goal_id: 1,
        objective_id: 10,
        children: [nestedSection],
      }
    );
    const nestedHtml = renderToStaticMarkup(
      <ElementArticle
        goal={goal}
        objective={objective}
        element={performanceGoal}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );

    expect(planHtml.match(/>Alignment</g)).toHaveLength(1);
    expect(planHtml).not.toContain("Alignments");
    expect(planHtml.indexOf("Alignment first item")).toBeLessThan(
      planHtml.indexOf("Alignment second item")
    );
    expect(planHtml).not.toContain("full source paragraph");
    expect(planHtml).not.toContain(
      "Alignment parent detail prose stays off the landing page."
    );
    expect(planHtml).not.toContain("Retired derived alignment");
    expect(planHtml).toContain('data-element-type="narrative_item"');
    expect(planHtml).toContain(">Other Measurements</button>");
    expect(planHtml).toContain(
      "The agency publishes additional performance information on its public website monthly."
    );

    expect(goalHtml.match(/>Goal Alignment</g)).toHaveLength(1);
    expect(goalHtml.indexOf("Goal Alignment first item")).toBeLessThan(
      goalHtml.indexOf("Goal Alignment second item")
    );
    expect(goalHtml).not.toContain("full source paragraph");

    expect(objectiveHtml.match(/>Objective Alignment</g)).toHaveLength(1);
    expect(objectiveHtml.indexOf("Objective Alignment first item")).toBeLessThan(
      objectiveHtml.indexOf("Objective Alignment second item")
    );
    expect(objectiveHtml).not.toContain("full source paragraph");

    expect(nestedHtml.match(/>Alignment with Administration</g)).toHaveLength(1);
    expect(
      nestedHtml.indexOf("Alignment with Administration first item")
    ).toBeLessThan(
      nestedHtml.indexOf("Alignment with Administration second item")
    );
    expect(nestedHtml).not.toContain("full source paragraph");
  });

  it("keeps narrative-item prose in its detail and omits a redundant parent-detail heading", () => {
    const child = element(402, "narrative_item", "Improve data sharing.", {
      parent_element_id: 401,
      agency_label: "Alignment Item",
      description:
        "Improve data sharing across agencies while preserving source-defined safeguards.",
    });
    const legacyTypedChild = element(
      403,
      "sub_objective",
      "Review program performance.",
      {
        parent_element_id: 401,
        sequence: 2,
        description:
          "The complete legacy evaluation activity remains on its detail page.",
      }
    );
    const parent = element(401, "narrative_section", "Alignment", {
      title: "Alignment",
      agency_label: "Alignment",
      source_heading: "Alignment",
      children: [child, legacyTypedChild],
    });
    const hierarchy = buildGoalHierarchy([]);

    const parentHtml = renderToStaticMarkup(
      <ElementArticle
        element={parent}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );
    const childHtml = renderToStaticMarkup(
      <ElementArticle
        element={child}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );
    const legacyTypedChildHtml = renderToStaticMarkup(
      <ElementArticle
        element={legacyTypedChild}
        hierarchy={hierarchy}
        onSelect={() => undefined}
      />
    );

    expect(parentHtml.match(/>Alignment</g)).toHaveLength(1);
    expect(parentHtml).toContain("Narrative section");
    expect(parentHtml).toContain("Improve data sharing.");
    expect(parentHtml).toContain("Review program performance.");
    expect(parentHtml).not.toContain(
      "Improve data sharing across agencies while preserving source-defined safeguards."
    );
    expect(parentHtml).not.toContain(
      "The complete legacy evaluation activity remains on its detail page."
    );
    expect(parentHtml).not.toContain("Narrative items");
    expect(parentHtml).not.toContain("Narrative Items");
    expect(childHtml).toContain(
      "Improve data sharing across agencies while preserving source-defined safeguards."
    );
    expect(legacyTypedChildHtml).toContain(
      "The complete legacy evaluation activity remains on its detail page."
    );
  });

  it("renders source-authored Why text but suppresses legacy policy alignments", () => {
    const policyText =
      "The President’s Management Agenda directs agencies to foster a merit-based federal workforce.";
    const whyText =
      `The agency’s operating context matters. ${policyText} ` +
      "The goal then explains the results expected for American workers.";
    const goal: Goal = {
      id: 1,
      number: "5",
      title: "Operate with integrity and accountability",
      plan_elements: [
        element(2, "why_statement", whyText, {
          agency_label: "Why It Matters",
          description: whyText.split(". ").slice(1).join(". "),
        }),
        element(3, "policy_alignment", policyText, {
          agency_label: "Policy Alignment",
          source_heading: "Why It Matters",
        }),
      ],
      objectives: [],
    };

    const html = renderToStaticMarkup(
      <GoalArticle
        goal={goal}
        hierarchy={buildGoalHierarchy([goal])}
        onSelect={() => undefined}
      />
    );

    expect(html).toContain("The agency’s operating context matters.");
    expect(html).toContain("results expected for American workers.");
    expect(html.match(/The President’s Management Agenda directs agencies/g)).toHaveLength(1);
    expect(html).not.toContain('data-element-type="policy_alignment"');
    expect(html).not.toContain("Policy Alignments");
    expect(html).not.toContain("Narrative shown in");
    expect(html).not.toContain("Source: Why It Matters");
    expect(html).not.toContain("p. 22");
  });

  it("renders complete objective Why, How, external-factor, and target text", () => {
    const objective: Objective = {
      id: 10,
      goal_id: 1,
      number: "1.4",
      title: "Deepen international engagement",
      measures: [],
      plan_elements: [
        element(
          11,
          "why_statement",
          "The opening rationale matters. Its complete remainder explains the stakes.",
          { agency_label: "Why It Matters" }
        ),
        element(
          12,
          "how_statement",
          "EXIM will convene its partners. It will also coordinate long-term implementation.",
          { agency_label: "How EXIM Will Achieve This Objective" }
        ),
        element(
          13,
          "external_factor",
          "International developments. Shifting priorities among G7 partners may affect delivery.",
          {
            agency_label: "External Factor",
            title: "International developments",
            description:
              "Shifting priorities among G7 partners may affect delivery.",
            source_heading: "External Factors",
          }
        ),
        element(
          14,
          "target_statement",
          "Successful hosting of the annual EXIM conference.",
          {
            agency_label: "Key Milestone",
            source_heading: "Key Milestones",
          }
        ),
        element(
          15,
          "policy_alignment",
          "A derived alignment that must not appear in extracted narrative.",
          { agency_label: "Policy Alignment" }
        ),
      ],
    };
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Support American exporters",
      objectives: [objective],
    };

    const html = renderToStaticMarkup(
      <ObjectiveArticle
        goal={goal}
        objective={objective}
        hierarchy={buildGoalHierarchy([goal])}
        onSelect={() => undefined}
      />
    );

    expect(html).toContain(
      "The opening rationale matters. Its complete remainder explains the stakes."
    );
    expect(html).toContain(
      "EXIM will convene its partners. It will also coordinate long-term implementation."
    );
    expect(html).toContain("International developments");
    expect(html).not.toContain(
      "Shifting priorities among G7 partners may affect delivery."
    );
    expect(html).toMatch(
      /data-element-type="external_factor" class="text-left font-normal/
    );
    expect(html).toContain("Successful hosting of the annual EXIM conference.");
    expect(html).toContain("External Factors");
    expect(html).toContain("Key Milestone");
    expect(html).not.toContain(
      "A derived alignment that must not appear in extracted narrative."
    );
    expect(html).not.toContain("Policy Alignments");
  });

  it("renders a source-labeled collaboration preamble with its child bullets after programs", () => {
    const preamble =
      "Through strategic partnerships, the NEA leads national initiatives that support arts learning. They include:";
    const objective: Objective = {
      id: 10,
      goal_id: 1,
      number: "1.3",
      title: "Provide opportunities for arts education",
      measures: [],
      plan_elements: [
        element(20, "critical_initiative", "Grants for Arts Projects.", {
          agency_label: "Contributing Program",
          initiative_type: "program",
        }),
        element(21, "external_collaboration", preamble, {
          agency_label: "External Collaborations",
          source_heading: "External Collaborations",
          children: [
            element(
              22,
              "external_collaboration",
              "Poetry Out Loud, a national poetry recitation competition.",
              {
                parent_element_id: 21,
                agency_label: "External Collaboration",
              }
            ),
            element(
              23,
              "external_collaboration",
              "Shakespeare in American Communities supports theater productions.",
              {
                parent_element_id: 21,
                agency_label: "External Collaboration",
              }
            ),
          ],
        }),
      ],
    };
    const goal: Goal = {
      id: 1,
      number: "1",
      title: "Expand access to the arts",
      objectives: [objective],
    };

    const html = renderToStaticMarkup(
      <ObjectiveArticle
        goal={goal}
        objective={objective}
        hierarchy={buildGoalHierarchy([goal])}
        onSelect={() => undefined}
      />
    );

    expect(html).not.toContain(">How<");
    expect(html).toContain(">External Collaborations<");
    expect(html).toContain("data-initiative-list");
    expect(html).toContain('data-initiative-kind="program"');
    expect(html).not.toContain(
      'class="rounded-full border border-border px-2.5 py-0.5'
    );
    expect(html).toContain(preamble);
    expect(html).toContain("Poetry Out Loud");
    expect(html).toContain("Shakespeare in American Communities");
    expect(html.indexOf("Contributing Programs")).toBeLessThan(
      html.indexOf("External Collaborations")
    );
  });
});

describe("PlanProfile document-owned element trees", () => {
  const goalMeasure = measure(500, "Goal indicator");
  const parentMeasure = measure(501, "Plan-level indicator");
  const strategyMeasure = measure(502, "Nested strategy indicator");
  const nestedStrategy = element(
    102,
    "sub_objective",
    "Strengthen plan-wide stewardship.",
    {
      agency_label: "Strategy",
      measures: [strategyMeasure],
    }
  );
  const retiredPolicyAlignment = element(
    104,
    "policy_alignment",
    "A derived policy alignment that is not source extraction.",
    {
      measures: [measure(503, "Derived alignment indicator")],
    }
  );
  const documentElement = element(
    101,
    "narrative_section",
    "Stewardship objectives.",
    {
      measures: [parentMeasure],
      children: [
        nestedStrategy,
        element(103, "subgoal", "Improve public trust."),
      ],
    }
  );
  const goal: Goal = {
    id: 1,
    number: "1",
    title: "Deliver the mission",
    measures: [goalMeasure],
    objectives: [],
  };

  it("counts measures and sub-objectives nested anywhere in document elements", () => {
    const summary = buildPlanSummaryContent(
      [goal],
      [documentElement, retiredPolicyAlignment]
    );

    expect(summary.measures.map((item) => item.id)).toEqual([500, 501, 502]);
    expect(summary.subObjectives).toEqual([nestedStrategy]);
    expect(summary.subGoals.map((item) => item.id)).toEqual([103]);
  });

  it("resolves nested document elements, strategy hashes, and their measures", () => {
    const orgIndex = new Map();

    expect(
      selectionFromHash([], [documentElement], orgIndex, "#element-102")
    ).toEqual({ type: "element", element: nestedStrategy });
    expect(
      selectionFromHash([], [documentElement], orgIndex, "#strategy-102")
    ).toEqual({ type: "element", element: nestedStrategy });
    expect(
      selectionFromHash([], [documentElement], orgIndex, "#indicator-502")
    ).toEqual({
      type: "measure",
      element: nestedStrategy,
      measure: strategyMeasure,
    });
    expect(
      selectionFromHash([], [documentElement], orgIndex, "#measure-502")
    ).toEqual({
      type: "measure",
      element: nestedStrategy,
      measure: strategyMeasure,
    });
    expect(
      selectionFromHash(
        [],
        [documentElement, retiredPolicyAlignment],
        orgIndex,
        "#element-104"
      )
    ).toBeNull();
    expect(
      selectionFromHash(
        [],
        [documentElement, retiredPolicyAlignment],
        orgIndex,
        "#indicator-503"
      )
    ).toBeNull();
  });
});
