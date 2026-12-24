import { describe, expect, it } from "vitest";

import { hasAcceptedFullExtraction } from "./full-extraction";

describe("hasAcceptedFullExtraction", () => {
  it("requires the active accepted status and completion timestamp", () => {
    expect(
      hasAcceptedFullExtraction({
        full_extraction_status: "accepted",
        full_extraction_completed_at: "2026-07-23T12:00:00Z",
      }),
    ).toBe(true);

    expect(
      hasAcceptedFullExtraction({
        full_extraction_status: "accepted",
      }),
    ).toBe(false);

    expect(
      hasAcceptedFullExtraction({
        full_extraction_status: "needs_review",
        full_extraction_completed_at: "2026-07-20T12:00:00Z",
      }),
    ).toBe(false);
  });

  it("does not infer acceptance from legacy document shape", () => {
    expect(hasAcceptedFullExtraction({})).toBe(false);
  });
});
