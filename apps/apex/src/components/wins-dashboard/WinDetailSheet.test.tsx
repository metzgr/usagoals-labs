import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { PressReleaseWinItem } from "@/api/client";
import { Sheet } from "@/components/ui/sheet";
import {
  WinDetailContent,
  WinEvidenceTable,
  WinMentionTagCloud,
  WinSourceBanner,
} from "./WinDetailSheet";

describe("WinSourceBanner", () => {
  it("shows the publication date and press release title without the domain", () => {
    const html = renderToStaticMarkup(
      <Sheet open>
        <WinSourceBanner
          publishedAt="2026-08-03T12:00:00Z"
          sourceTitle="Treasury Announces Main Street Investment"
        />
      </Sheet>
    );

    expect(html).toContain("data-win-source-banner");
    expect(html).toContain("August 3, 2026");
    expect(html).toContain("Treasury Announces Main Street Investment");
    expect(html).toContain(
      'aria-label="August 3, 2026 · Treasury Announces Main Street Investment"'
    );
    expect(html).not.toContain("example.gov");
  });
});

describe("WinEvidenceTable", () => {
  it("renders press release evidence as source-labeled quote rows", () => {
    const html = renderToStaticMarkup(
      <WinEvidenceTable
        sourceUrl="https://www.example.gov/news/releases/42"
        snippets={["First source quote.", "• Second source quote."]}
      />
    );

    expect(html).toContain("data-win-evidence-table");
    expect(html).toContain("From press release");
    expect(html).toContain("“First source quote.”");
    expect(html).toContain("“Second source quote.”");
    expect(html).not.toContain("list-disc");
  });
});

describe("WinMentionTagCloud", () => {
  it("combines and deduplicates geography and population mentions as pills", () => {
    const html = renderToStaticMarkup(
      <WinMentionTagCloud
        mentions={["Tennessee", "Rural communities", "tennessee"]}
      />
    );

    expect(html).toContain("data-win-mention-tags");
    expect(html).toContain("Tennessee");
    expect(html).toContain("Rural communities");
    expect(html.match(/Tennessee/g)).toHaveLength(1);
    expect(html).not.toContain("list-disc");
    expect(html).not.toContain("bg-background");
  });
});

describe("WinDetailSheet", () => {
  it("shows the win summary, alignment, plan relationship, and mention tags", () => {
    const win: PressReleaseWinItem = {
      id: 1,
      press_release_id: 10,
      press_release_title: "Treasury Announces Main Street Investment",
      press_release_url: "https://www.example.gov/news/releases/42",
      press_release_published_at: "2026-08-03T12:00:00Z",
      objective_id: 101,
      objective_number: "1.1",
      objective_title: "Strengthen local investment",
      goal_id: 1,
      goal_number: "1",
      goal_title: "Increase Main Street growth",
      win_title: "Capital reaches underserved businesses",
      win_description: "New capital expanded access for underserved businesses.",
      rationale: "Legacy metadata-table rationale.",
      evidence_snippets: ["The program committed new capital."],
      geographies: [{ id: 1, geography: "Tennessee" }],
      populations: [{ id: 2, population: "Rural communities" }],
      key_stats: [{ id: 3, stat: "$50 million invested" }],
      organization_mentions: [],
    };

    const html = renderToStaticMarkup(
      <Sheet open>
        <WinDetailContent win={win} />
      </Sheet>
    );

    expect(html).toContain('data-preview-field-stack="true"');
    expect(html.match(/data-preview-field-card="true"/g)).toHaveLength(4);
    expect(html).toContain('data-preview-field-label="Bottom Line Up Front"');
    expect(html).toContain('data-preview-field-label="Alignment"');
    expect(html).toContain('data-preview-field-label="Key Stats"');
    expect(html).toContain('data-preview-field-label="Mentions"');
    expect(html).toContain("New capital expanded access for underserved businesses.");
    expect(html).toContain("Legacy metadata-table rationale.");
    expect(html).toContain('data-plan-relationship-card="true"');
    expect(html).toContain(">1</span>");
    expect(html).toContain("bg-white");
    expect(html).toContain("Increase Main Street growth");
    expect(html).toContain("1.1");
    expect(html).toContain("Strengthen local investment");
    expect(html).toContain("Tennessee");
    expect(html).toContain("Rural communities");
    expect(html).toMatch(
      /data-preview-field-label="Alignment"[\s\S]*data-plan-relationship-card="true"[\s\S]*data-preview-field-label="Mentions"/
    );
    expect(html).not.toContain('class="whitespace-pre-wrap break-words px-4"');
    expect(html).toContain("$50 million invested");
    expect(html.match(/▶/g)).toHaveLength(1);
    expect(html).toContain('class="flex flex-col gap-2.5 px-4"');
    expect(html).not.toContain("<dt");
  });
});
