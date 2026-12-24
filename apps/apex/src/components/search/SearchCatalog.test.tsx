import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { SearchCatalogGroup } from "@/api/client";
import {
  buildGroupExcerptFilters,
  catalogGroupKey,
  SearchCatalog,
  SearchCatalogCard,
} from "@/components/search/SearchCatalog";

const group: SearchCatalogGroup = {
  kind: "objective",
  entity_type: "objective",
  id: 12,
  title: "Strengthen resilient public services",
  number: "1.2",
  document_id: 4,
  document_title: "FY 2026–2030 Strategic Plan",
  fiscal_year: "FY2026-30",
  fiscal_period_start: "2026",
  fiscal_period_end: "2030",
  agency_name: "Test Department",
  agency_abbreviation: "TEST",
  profile_href: "/extraction/4#objective-12",
  excerpt_count: 2,
  has_more: false,
  excerpts: [
    {
      type: "measure",
      id: 31,
      title: "Continuity readiness",
      excerpt: "Improve resilience across essential services.",
      source_page: 19,
      profile_href: "/extraction/4#indicator-31",
      element_label: "Measure",
    },
  ],
};

describe("SearchCatalogCard", () => {
  it("keeps catalog entity types distinct when numeric IDs collide", () => {
    expect(catalogGroupKey(group)).toBe("objective-objective-12");
    expect(
      catalogGroupKey({ ...group, kind: "goal", entity_type: "goal" })
    ).toBe("goal-goal-12");
  });

  it("retains the active A-11 term when loading the next excerpt batch", () => {
    expect(buildGroupExcerptFilters(10, "agency_priority_goal")).toEqual({
      a11_term: "agency_priority_goal",
      limit: 10,
      offset: 10,
    });
  });

  it("renders the parent destination and exact excerpt destination separately", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalogCard group={group} query="resilience" />
      </MemoryRouter>
    );

    expect(html).toContain(">Objective<");
    expect(html).not.toContain("2026–30");
    expect(html).toContain("2 matches");
    expect(html).toContain('title="Measure"');
    expect(html).toContain("FY 2026–2030 Strategic Plan");
    expect(html).toContain('href="/extraction/4#objective-12"');
    expect(html).toContain('href="/extraction/4#indicator-31"');
    expect(html).toContain('href="/extraction/4"');
    expect(html).toContain("<mark");
    expect(html).toContain("resilience");
    expect(html.indexOf("data-card-source-banner")).toBeLessThan(
      html.indexOf("data-card-excerpts")
    );
  });

  it("renders a compact parent card without excerpt tickets when browsing", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalogCard group={group} query="" />
      </MemoryRouter>
    );

    expect(html).toContain("h-[172px]");
    expect(html).toContain("Strengthen resilient public services");
    expect(html).toContain("FY 2026–2030 Strategic Plan");
    expect(html).not.toContain("2 matches");
    expect(html).not.toContain('href="/extraction/4#indicator-31"');
  });

  it("capitalizes measure titles for display without changing the source group", () => {
    const measureGroup = {
      ...group,
      kind: "measure" as const,
      entity_type: "measure" as const,
      title: "administrative cycle times",
    };
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalogCard group={measureGroup} query="" />
      </MemoryRouter>
    );

    expect(html).toContain("Administrative cycle times");
    expect(measureGroup.title).toBe("administrative cycle times");
  });

  it("uses the singular match label for one result", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalogCard
          group={{ ...group, excerpt_count: 1 }}
          query="resilience"
        />
      </MemoryRouter>
    );

    expect(html).toContain("1 match");
    expect(html).not.toContain("1 matches");
  });
});

describe("SearchCatalog", () => {
  it("shows only the spinner while the initial catalog is loading", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalog
          query="resilience"
          groups={[]}
          ready
          loading
          error={null}
          page={0}
          totalPages={0}
          onPreviousPage={() => undefined}
          onNextPage={() => undefined}
        />
      </MemoryRouter>
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('class="sr-only">Loading</span>');
    expect(html).not.toContain(">Searching</div>");
  });

  it("uses masonry columns for variable-height excerpt cards", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalog
          query="resilience"
          groups={[group]}
          totalExcerpts={2}
          ready
          loading={false}
          error={null}
          page={0}
          totalPages={1}
          onPreviousPage={() => undefined}
          onNextPage={() => undefined}
        />
      </MemoryRouter>
    );

    expect(html).toContain('data-catalog-layout="masonry"');
    expect(html).toContain("columns-1");
    expect(html).toContain("break-inside-avoid");
  });

  it("renders catalog pagination with a disabled previous action on the first page", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchCatalog
          query=""
          groups={[group]}
          totalGroups={61}
          ready
          loading={false}
          error={null}
          page={0}
          totalPages={3}
          onPreviousPage={() => undefined}
          onNextPage={() => undefined}
        />
      </MemoryRouter>
    );

    expect(html).toContain("61 cards");
    expect(html).toContain("Page 1 of 3");
    expect(html).toContain("Previous");
    expect(html).toContain("Next");
    expect(html).toContain("disabled");
  });
});
