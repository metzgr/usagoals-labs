import { describe, expect, it, vi } from "vitest";

vi.mock("@/pages/PlanProfile", () => ({
  MeasureTrendCard: () => null,
}));

import {
  buildPlanBodyCatalogFilters,
} from "@/components/explore/ExploreDetailSheet";

describe("ExploreDetailSheet plan request", () => {
  it("loads the complete goal catalog for the selected plan", () => {
    expect(buildPlanBodyCatalogFilters(42)).toEqual({
      document_id: 42,
      group_kind: "goal",
      topline_goals_only: true,
      group_limit: 100,
    });
  });
});
