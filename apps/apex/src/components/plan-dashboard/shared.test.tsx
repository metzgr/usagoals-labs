import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GoalSection, PriorityMarkerIcon } from "./shared";

describe("PriorityMarkerIcon", () => {
  it("renders the outline Lucide astroid marker", () => {
    const html = renderToStaticMarkup(<PriorityMarkerIcon />);

    expect(html).toContain("lucide-sparkle");
    expect(html).toContain('fill="none"');
    expect(html).not.toContain("lucide-star");
  });
});

describe("GoalSection", () => {
  it("keeps the goal divider outside the sticky heading", () => {
    const html = renderToStaticMarkup(
      <GoalSection
        goal={{ id: 1, number: "2", title: "Secure the supply chain", objectives: [] }}
      >
        <p>Goal content</p>
      </GoalSection>
    );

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
