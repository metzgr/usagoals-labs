import { describe, expect, it } from "vitest";

import {
  parsePlanProfileDetail,
  planProfileDetailParam,
} from "@/lib/plan-profile-url-state";

describe("plan profile URL detail state", () => {
  it("round-trips connection identities without interpreting their structure", () => {
    const detail = {
      type: "connection" as const,
      key: "ai_use_case_inventory:42:objective-7",
    };
    expect(parsePlanProfileDetail(planProfileDetailParam(detail))).toEqual(detail);
  });

  it("parses canonical measure and win identities", () => {
    expect(parsePlanProfileDetail("measure:12")).toEqual({
      type: "measure",
      id: 12,
    });
    expect(parsePlanProfileDetail("win:34")).toEqual({
      type: "win",
      id: 34,
    });
  });

  it("rejects missing, malformed, and unsafe identities", () => {
    expect(parsePlanProfileDetail(null)).toBeNull();
    expect(parsePlanProfileDetail("connection:")).toBeNull();
    expect(parsePlanProfileDetail("measure:0")).toBeNull();
    expect(parsePlanProfileDetail("measure:1.5")).toBeNull();
    expect(parsePlanProfileDetail("win:not-a-number")).toBeNull();
    expect(
      parsePlanProfileDetail("win:999999999999999999999")
    ).toBeNull();
    expect(parsePlanProfileDetail("press-release:3")).toBeNull();
  });
});
