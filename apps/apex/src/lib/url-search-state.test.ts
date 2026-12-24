import { describe, expect, it } from "vitest";

import {
  buildUrlDetailEntryState,
  buildUrlSearchNavigationTarget,
  isUrlDetailEntryState,
  parseOptionalStableSearchParam,
  parseSearchScalar,
  parseStableSearchParam,
  patchUrlSearchParams,
} from "@/lib/url-search-state";

describe("URL search state helpers", () => {
  it("uses scalar defaults and accepts only stable finite values", () => {
    const params = new URLSearchParams("view=connections&source=unexpected");

    expect(parseSearchScalar(params, "view", "text")).toBe("connections");
    expect(parseSearchScalar(params, "q", "all records")).toBe("all records");
    expect(
      parseStableSearchParam(
        params,
        "view",
        ["text", "connections"] as const,
        "text"
      )
    ).toBe("connections");
    expect(
      parseStableSearchParam(
        params,
        "source",
        ["strategic_plan", "ai_use_case_inventory"] as const,
        "strategic_plan"
      )
    ).toBe("strategic_plan");
    expect(
      parseOptionalStableSearchParam(
        params,
        "source",
        ["strategic_plan", "ai_use_case_inventory"] as const
      )
    ).toBeNull();
  });

  it("deletes nullish and empty values while retaining false and zero", () => {
    const original = new URLSearchParams(
      "view=connections&q=opioid&source=strategic_plan&group=goal"
    );
    const patched = patchUrlSearchParams(original, {
      q: "",
      source: null,
      group: undefined,
      page: 0,
      highImpact: false,
    });

    expect(patched.get("view")).toBe("connections");
    expect(patched.has("q")).toBe(false);
    expect(patched.has("source")).toBe(false);
    expect(patched.has("group")).toBe(false);
    expect(patched.get("page")).toBe("0");
    expect(patched.get("highImpact")).toBe("false");
    expect(original.get("q")).toBe("opioid");
  });

  it("round-trips Unicode and reserved characters through URLSearchParams", () => {
    const query = "opioid treatment & naloxone — α";
    const patched = patchUrlSearchParams("", {
      q: query,
      priority: "goal:3/secure borders",
    });

    expect(patched.get("q")).toBe(query);
    expect(patched.get("priority")).toBe("goal:3/secure borders");
    expect(patched.toString()).toContain("%26");
    expect(patched.toString()).toContain("%CE%B1");
  });

  it("changes only named parameters", () => {
    const patched = patchUrlSearchParams(
      "view=connections&utm_campaign=briefing&legacy=kept&source=strategic_plan",
      {
        source: "ai_use_case_inventory",
        connection: "ai:42",
      }
    );

    expect(Object.fromEntries(patched)).toEqual({
      view: "connections",
      utm_campaign: "briefing",
      legacy: "kept",
      source: "ai_use_case_inventory",
      connection: "ai:42",
    });
  });

  it("builds a navigation target without dropping the current hash", () => {
    const target = buildUrlSearchNavigationTarget(
      {
        pathname: "/extraction/1625",
        search: "?view=connections&unrelated=kept",
        hash: "#objective-3.1",
      },
      {
        q: "border intelligence",
        connection: "ai:42",
      }
    );

    expect(target.pathname).toBe("/extraction/1625");
    expect(target.hash).toBe("#objective-3.1");
    expect(Object.fromEntries(new URLSearchParams(target.search))).toEqual({
      view: "connections",
      unrelated: "kept",
      q: "border intelligence",
      connection: "ai:42",
    });
  });

  it("marks the exact detail entries that should close with browser Back", () => {
    const state = buildUrlDetailEntryState(
      { from: "catalog" },
      "detail",
      "measure:42"
    );

    expect(state).toMatchObject({ from: "catalog" });
    expect(isUrlDetailEntryState(state, "detail", "measure:42")).toBe(true);
    expect(isUrlDetailEntryState(state, "detail", "measure:7")).toBe(false);
    expect(isUrlDetailEntryState(state, "other", "measure:42")).toBe(false);
  });

  it("treats unmarked shared links as direct detail entries", () => {
    expect(isUrlDetailEntryState(null, "detail", "goal:7")).toBe(false);
    expect(isUrlDetailEntryState({ from: "share" }, "detail", "goal:7")).toBe(
      false
    );
  });
});
