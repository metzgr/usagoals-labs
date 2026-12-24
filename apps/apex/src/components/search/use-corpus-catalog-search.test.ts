import { describe, expect, it } from "vitest";

import type { SearchCatalogGroup } from "@/api/client";
import {
  buildCorpusCatalogRequestFilters,
  orderCorpusCatalogGroups,
} from "@/components/search/use-corpus-catalog-search";

describe("catalog request filters", () => {
  it("retains the active A-11 term across paginated catalog requests", () => {
    expect(
      buildCorpusCatalogRequestFilters(
        {
          a11Term: "agency_priority_goal",
          agencyId: 7,
          groupKind: "objective",
        },
        2
      )
    ).toEqual({
      a11_term: "agency_priority_goal",
      agency_id: 7,
      group_kind: "objective",
      order: "balanced",
      group_limit: 30,
      group_offset: 60,
      excerpt_limit: 10,
    });
  });

  it("promotes plan cards locally for an agency-scoped All view", () => {
    const goal = { kind: "goal", id: 1 } as SearchCatalogGroup;
    const plan = { kind: "plan", id: 2 } as SearchCatalogGroup;
    const measure = { kind: "measure", id: 3 } as SearchCatalogGroup;
    const groups = [goal, plan, measure];

    expect(orderCorpusCatalogGroups(groups, { agencyId: 29 })).toEqual([
      plan,
      goal,
      measure,
    ]);
    expect(orderCorpusCatalogGroups(groups, {})).toBe(groups);
    expect(
      orderCorpusCatalogGroups(groups, {
        agencyId: 29,
        groupKind: "goal",
      })
    ).toBe(groups);
  });
});
