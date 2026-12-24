import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { SearchCatalogGroup } from "@/api/client";

vi.mock("@/components/explore/ExploreDetailSheet", () => ({
  ExploreDetailSheet: () => null,
}));

import Explore, {
  buildAgencyFilterOptions,
  CATALOG_TABS,
  exploreUrlState,
  formatCatalogCount,
  resolveExploreDetailGroup,
  tabCount,
  tabGroupKind,
} from "@/pages/Explore";

describe("Explore filters", () => {
  it("renders the exact A-11 Part 6 filter control", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Explore />
      </MemoryRouter>
    );

    expect(html).toContain("Filter by A-11 Part 6 term");
  });

  it("shows five catalog facets with no default selection", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Explore />
      </MemoryRouter>
    );

    const labels = ["Plans", "Goals", "Objectives", "Measures", "Questions"];
    const positions = labels.map((label) => html.indexOf(`>${label}</p>`));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    expect(html).not.toContain(">All</p>");
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain(">Subgoals</p>");
  });

  it("maps Questions to the question facet and includes questions in the total", () => {
    expect(CATALOG_TABS.map((tab) => tab.label)).toEqual([
      "Plans",
      "Goals",
      "Objectives",
      "Measures",
      "Questions",
    ]);
    expect(tabGroupKind("objectives")).toBe("objective");
    expect(tabGroupKind("questions")).toBe("question");
    expect(
      tabCount(
        {
          agencies: 25,
          plans: 25,
          goals: 97,
          objectives: 322,
          measures: 577,
          questions: 24,
          excerpts: 0,
        },
        "everything"
      )
    ).toBe(1_045);
    expect(formatCatalogCount(1_045)).toBe("1,045");
  });

  it("groups agencies by CFO Act status and sorts within each group", () => {
    expect(
      buildAgencyFilterOptions([
        { id: 3, name: "Zulu Commission", isCfoActAgency: false },
        { id: 2, name: "Beta Department", isCfoActAgency: true },
        { id: 1, name: "Alpha Department", isCfoActAgency: true },
        { id: 4, name: "Alpha Commission", isCfoActAgency: false },
      ])
    ).toEqual([
      { key: "1", label: "Alpha Department", group: "CFO Act" },
      { key: "2", label: "Beta Department", group: "CFO Act" },
      { key: "4", label: "Alpha Commission", group: "Non-CFO Act" },
      { key: "3", label: "Zulu Commission", group: "Non-CFO Act" },
    ]);
  });

  it("parses canonical Explore URL state with one-based pages", () => {
    expect(
      exploreUrlState(
        new URLSearchParams({
          q: "opioid treatment",
          type: "objectives",
          agency: "11",
          a11: "agency_priority_goal",
          page: "3",
          detail: "objective-objective-42",
        })
      )
    ).toEqual({
      query: "opioid treatment",
      activeTab: "objectives",
      agencyId: 11,
      a11Term: "agency_priority_goal",
      page: 2,
      detailKey: "objective-objective-42",
    });
  });

  it("falls back safely for invalid optional URL values", () => {
    expect(
      exploreUrlState(
        new URLSearchParams(
          "type=unknown&agency=-2&a11=not-a-term&page=0&detail=goal-goal-7"
        )
      )
    ).toEqual({
      query: "",
      activeTab: "everything",
      agencyId: undefined,
      a11Term: undefined,
      page: 0,
      detailKey: "goal-goal-7",
    });

    expect(exploreUrlState(new URLSearchParams("page=9007199254740992")).page).toBe(0);
  });

  it("hydrates the selected Questions catalog type directly from the URL", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/explore?type=questions&q=service"]}>
        <Explore />
      </MemoryRouter>
    );

    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>.*?>Questions<\/p>/);
    expect(html).toContain('value="service"');
  });

  it("resolves a shared detail key only after that group is loaded", () => {
    const group = {
      kind: "goal",
      entity_type: "goal",
      id: 42,
    } as SearchCatalogGroup;

    expect(resolveExploreDetailGroup([], "goal-goal-42")).toBeNull();
    expect(resolveExploreDetailGroup([group], "goal-goal-42")).toBe(group);
    expect(resolveExploreDetailGroup([group], "objective-objective-42")).toBeNull();
  });
});
