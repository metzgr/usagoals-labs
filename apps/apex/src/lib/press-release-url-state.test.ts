import { describe, expect, it } from "vitest";

import {
  defaultPressReleaseSortDirection,
  parsePressReleaseDetailId,
  pressReleaseDetailParam,
  pressReleaseReviewUrlState,
} from "@/lib/press-release-url-state";

describe("press release URL state", () => {
  it("uses the omitted-parameter defaults", () => {
    expect(pressReleaseReviewUrlState(new URLSearchParams())).toEqual({
      query: "",
      matchQuery: "",
      showMatchesOnly: false,
      sortKey: "matches",
      sortDirection: "desc",
      detail: null,
      detailId: null,
    });
  });

  it("parses all shareable review controls", () => {
    const state = pressReleaseReviewUrlState(
      new URLSearchParams(
        "q=opioid&matched=1&sort=title&dir=desc&match_q=naloxone&detail=press-release%3A42"
      )
    );

    expect(state).toEqual({
      query: "opioid",
      matchQuery: "naloxone",
      showMatchesOnly: true,
      sortKey: "title",
      sortDirection: "desc",
      detail: "press-release:42",
      detailId: 42,
    });
  });

  it("falls back safely for invalid finite values", () => {
    const state = pressReleaseReviewUrlState(
      new URLSearchParams("sort=unknown&dir=sideways&matched=true")
    );

    expect(state.sortKey).toBe("matches");
    expect(state.sortDirection).toBe("desc");
    expect(state.showMatchesOnly).toBe(false);
  });

  it("uses ascending as the omitted direction for title sorting", () => {
    expect(
      pressReleaseReviewUrlState(new URLSearchParams("sort=title")).sortDirection
    ).toBe("asc");
    expect(defaultPressReleaseSortDirection("title")).toBe("asc");
    expect(defaultPressReleaseSortDirection("published_at")).toBe("desc");
  });

  it("accepts only canonical positive safe detail IDs", () => {
    expect(pressReleaseDetailParam(17)).toBe("press-release:17");
    expect(parsePressReleaseDetailId("press-release:17")).toBe(17);
    expect(parsePressReleaseDetailId("release:17")).toBeNull();
    expect(parsePressReleaseDetailId("press-release:0")).toBeNull();
    expect(
      parsePressReleaseDetailId("press-release:999999999999999999999")
    ).toBeNull();
  });
});
