import { describe, expect, it } from "vitest";

import type { SearchCatalogGroup } from "@/api/client";
import {
  exploreCatalogReducer,
  type ExploreCatalogState,
} from "@/components/explore/explore-catalog-state";

const detailGroup = {
  kind: "plan",
  entity_type: "document",
  id: 12,
  document_id: 12,
  document_title: "Plan",
  title: "Plan",
  profile_href: "/extraction/12",
  excerpt_count: 0,
  excerpts: [],
  has_more: false,
} satisfies SearchCatalogGroup;

describe("explore catalog state", () => {
  it("returns to page zero and closes stale detail when the term changes", () => {
    const state: ExploreCatalogState = {
      page: 3,
      detailGroup,
      a11Term: "strategic_goal",
    };

    expect(
      exploreCatalogReducer(state, {
        type: "select_a11_term",
        term: "agency_priority_goal",
      })
    ).toEqual({
      page: 0,
      detailGroup: null,
      a11Term: "agency_priority_goal",
    });
  });

  it("clears the term without changing unrelated catalog state", () => {
    const state: ExploreCatalogState = {
      page: 2,
      detailGroup,
      a11Term: "cross_agency_priority_goal",
    };

    expect(
      exploreCatalogReducer(state, { type: "select_a11_term", term: undefined })
    ).toEqual({ page: 0, detailGroup: null, a11Term: undefined });
  });
});
