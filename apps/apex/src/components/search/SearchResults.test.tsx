import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SearchResult } from "@/api/client";
import {
  escapeSearchRegex,
  HighlightedSearchText,
  SearchExcerptList,
  searchResultLabel,
} from "./SearchResults";

describe("HighlightedSearchText", () => {
  it("highlights every case-insensitive occurrence", () => {
    const html = renderToStaticMarkup(
      <HighlightedSearchText text="Security supports national SECURITY goals." query="security" />
    );
    expect(html.match(/<mark/g)).toHaveLength(2);
    expect(html).toContain(">Security</mark>");
    expect(html).toContain(">SECURITY</mark>");
  });

  it("treats regular-expression characters as literal text", () => {
    const query = "C++";
    expect(() => new RegExp(escapeSearchRegex(query))).not.toThrow();
    const html = renderToStaticMarkup(
      <HighlightedSearchText text="C++ modernization" query={query} />
    );
    expect(html.match(/<mark/g)).toHaveLength(1);
  });

  it("highlights typographic apostrophes for a straight-apostrophe query", () => {
    const html = renderToStaticMarkup(
      <HighlightedSearchText
        text="Aligns to the President’s Management Agenda."
        query="president's management agenda"
      />
    );

    expect(html.match(/<mark/g)).toHaveLength(1);
    expect(html).toContain(">President’s Management Agenda</mark>");
  });
});

describe("searchResultLabel", () => {
  it("uses corpus hierarchy labels", () => {
    expect(
      searchResultLabel({ type: "goal", id: 1, goal_number: "2" } as SearchResult)
    ).toBe("Goal 2");
    expect(
      searchResultLabel({ type: "objective", id: 2, objective_number: "2.1" } as SearchResult)
    ).toBe("Objective 2.1");
    expect(
      searchResultLabel({
        type: "plan_element",
        id: 3,
        element_type: "success_criteria",
      } as SearchResult)
    ).toBe("success criteria");
  });
});

describe("SearchExcerptList", () => {
  it("shows only the spinner while the initial excerpts are loading", () => {
    const html = renderToStaticMarkup(
      <SearchExcerptList
        query="resilience"
        results={[]}
        ready
        loading
        loadingMore={false}
        error={null}
        hasMore={false}
        onLoadMore={() => undefined}
      />
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('class="sr-only">Loading</span>');
    expect(html).not.toContain("Searching excerpts");
  });
});
