import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PressReleaseWinItem } from "@/api/client";

vi.mock("./WinDetailSheet", () => ({
  WinDetailSheet: () => null,
}));

import { WinsByGoal } from "./WinsByGoal";

const wins: PressReleaseWinItem[] = [
  {
    id: 1,
    press_release_id: 10,
    press_release_title: "Historic recovery milestone",
    press_release_url: "https://example.test/releases/10",
    press_release_published_at: "2026-08-03T12:00:00Z",
    objective_id: 101,
    objective_number: "1.1",
    objective_title: "Strengthen recovery",
    goal_id: 1,
    goal_number: "1",
    goal_title: "Protect the American people",
    win_title: "Overdose deaths decline",
    evidence_snippets: [],
    geographies: [],
    populations: [],
    key_stats: [],
    organization_mentions: [],
  },
];

describe("WinsByGoal", () => {
  it("defaults to the by-goal view with the latest publication date", () => {
    const html = renderToStaticMarkup(<WinsByGoal wins={wins} />);

    expect(html).toContain('aria-label="Wins by goal"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("As of August 3, 2026");
    expect(html).toContain("Protect the American people");
    expect(html).not.toContain("By date");
    expect(html).toContain(
      'class="flex flex-col gap-4 border-t-[3px] border-foreground pb-6"'
    );
    expect(html).toContain(
      'class="sticky z-[15] flex items-center gap-3 bg-background pb-2 pt-[18px]"'
    );
    expect(html).not.toContain(
      'class="sticky z-[15] flex items-center gap-3 bg-background pb-2 pt-[18px] border-t-[3px] border-foreground"'
    );
  });
});
