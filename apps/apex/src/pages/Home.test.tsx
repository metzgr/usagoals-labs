import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import Home from "@/pages/Home";

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    authenticationEnabled: true,
    displayName: "Ivan Metzger",
    initials: "IM",
    team: { role: "team_admin" },
    logout: vi.fn(),
  }),
}));

describe("Home", () => {
  it("renders the homepage navigation, centered hero, and three primary actions", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    expect(html).toContain('aria-label="Homepage navigation"');
    expect(html).toContain("Ivan Metzger");
    expect(html).toContain("Team Administrator");
    expect(html).toContain(">IM<");
    expect(html).not.toContain('aria-label="USA"');
    expect(html).toContain(">Sign out<");
    expect(html).toContain("lucide-log-out");
    expect(html).not.toContain(">Review<");
    expect(html).not.toContain("touchpoints.app.cloud.gov");
    expect(html).toContain("home-hero");
    expect(html).toContain("font-bold uppercase");
    expect(html).toContain('aria-label="USA Goals"');
    expect(html).toContain("data-watercolor-conveyor");
    expect(html).toContain("data-depth-responsive");
    expect(html).toContain('data-word="USA"');
    expect(html).toContain('data-word="Goals"');
    expect(html).toContain("home-wordmark relative isolate");
    expect(html.match(/title-reveal block/g)).toHaveLength(2);
    expect(html).not.toContain("linear-gradient(to_right");
    expect(html).toContain("font-schoolbook");
    expect(html).toContain("The Great Experiment at work");
    expect(html).toContain('href="/explore"');
    expect(html.match(/class="home-action /g)).toHaveLength(3);
    expect(html).not.toContain("w-screen");
    expect(html).toContain("home-actions mx-auto grid");
    expect(html).toContain("duration-200 hover:bg-white");
    expect(html.match(/size-\[18px\]/g)).toHaveLength(3);
    expect(html.match(/group-hover:bg-foreground group-hover:text-white/g)).toHaveLength(3);
    expect(html).toContain("lucide-layout-grid");
    expect(html).toContain("lucide-globe");
    expect(html).toContain("lucide-megaphone");
    expect(html.match(/cursor-pointer/g)).toHaveLength(1);
    expect(html.match(/cursor-default/g)).toHaveLength(2);
    expect(html).not.toContain("group-hover:text-background");
    expect(html).toContain(">Explore<");
    expect(html).toContain(">Analyze<");
    expect(html).toContain(">Mobilize<");
    expect(html).toContain(
      "Browse plans, goals, measures, and Administration wins"
    );
    expect(html).toContain(
      "Use AI to compare priorities, uncover connections, and surface gaps"
    );
    expect(html).toContain(
      "Generate briefs and presentations for coordinating stakeholders"
    );
    expect(html.match(/block font-cond /g)).toHaveLength(3);
    expect(html).not.toContain("adipiscing elit.");
    expect(html).not.toContain("dolore magna aliqua.");
    expect(html).not.toContain("ullamco laboris.");
    expect(html.match(/text-muted-foreground/g)).toHaveLength(4);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });
});
