import { describe, expect, it } from "vitest";

import type { PressReleaseWinItem } from "@/api/client";
import {
  dedupeWinsForConsolidatedList,
  dedupeWinsWithinObjectives,
} from "./wins-deduplication";

function win(
  id: number,
  objectiveId: number,
  title: string | null,
  pressReleaseTitle = "Treasury release",
  overrides: Partial<PressReleaseWinItem> = {}
): PressReleaseWinItem {
  return {
    id,
    press_release_id: id,
    press_release_title: pressReleaseTitle,
    press_release_url: `https://example.test/releases/${id}`,
    objective_id: objectiveId,
    objective_title: `Objective ${objectiveId}`,
    goal_id: 1,
    goal_title: "Goal 1",
    win_title: title,
    evidence_snippets: [],
    geographies: [],
    populations: [],
    key_stats: [],
    organization_mentions: [],
    ...overrides,
  };
}

describe("dedupeWinsWithinObjectives", () => {
  it(
    "shows one normalized title per objective while retaining it across objectives",
    () => {
      const first = win(1, 10, "Delivered $20B in tax relief", undefined, {
        confidence: "high",
      });
      const duplicate = win(2, 10, "  DELIVERED   $20B in tax relief  ");
      const otherObjective = win(3, 20, "Delivered $20B in tax relief");
      const distinct = win(4, 10, "Launched a new taxpayer service");

      const result = dedupeWinsWithinObjectives([
        first,
        duplicate,
        otherObjective,
        distinct,
      ]);

      expect(result).toEqual([first, otherObjective, distinct]);
    }
  );

  it("uses the press-release title when a curated win title is absent", () => {
    const first = win(1, 10, null, "Treasury launches service");
    const duplicate = win(2, 10, null, " treasury launches service ");

    expect(dedupeWinsWithinObjectives([first, duplicate])).toEqual([duplicate]);
  });

  it("selects the strongest representative regardless of input order", () => {
    const lowConfidence = win(10, 10, "Convened finance leaders", undefined, {
      confidence: "low",
      press_release_published_at: "2026-07-20",
    });
    const highConfidence = win(5, 10, "Convened finance leaders", undefined, {
      confidence: "high",
      press_release_published_at: "2026-07-01",
    });

    expect(
      dedupeWinsWithinObjectives([lowConfidence, highConfidence])
    ).toEqual([highConfidence]);
    expect(
      dedupeWinsWithinObjectives([highConfidence, lowConfidence])
    ).toEqual([highConfidence]);
  });

  it("prefers a curated title over an equivalent fallback title", () => {
    const fallback = win(10, 10, null, "Convened finance leaders", {
      confidence: "high",
    });
    const curated = win(5, 10, "Convened finance leaders", undefined, {
      confidence: "low",
    });

    expect(dedupeWinsWithinObjectives([fallback, curated])).toEqual([curated]);
  });

  it("does not collapse materially different punctuation or numbers", () => {
    const billion = win(1, 10, "Secured $20B in financing");
    const million = win(2, 10, "Secured $20M in financing");
    const period = win(3, 10, "Secured $20B in financing.");

    expect(dedupeWinsWithinObjectives([billion, million, period])).toEqual([
      billion,
      million,
      period,
    ]);
  });
});

describe("dedupeWinsForConsolidatedList", () => {
  it("removes alignment copies without merging distinct release wins", () => {
    const first = win(1, 10, "Launched taxpayer accounts", undefined, {
      press_release_id: 50,
      confidence: "low",
    });
    const strongerDuplicate = win(
      2,
      20,
      "  LAUNCHED   taxpayer accounts  ",
      undefined,
      {
        press_release_id: 50,
        confidence: "high",
      }
    );
    const distinctWinInRelease = win(
      3,
      30,
      "Opened account enrollment",
      undefined,
      { press_release_id: 50 }
    );
    const sameTitleInAnotherRelease = win(
      4,
      40,
      "Launched taxpayer accounts",
      undefined,
      { press_release_id: 51 }
    );

    expect(
      dedupeWinsForConsolidatedList([
        first,
        strongerDuplicate,
        distinctWinInRelease,
        sameTitleInAnotherRelease,
      ])
    ).toEqual([
      strongerDuplicate,
      distinctWinInRelease,
      sameTitleInAnotherRelease,
    ]);
  });
});
