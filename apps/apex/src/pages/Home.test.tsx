import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import Home from "@/pages/Home";

describe("Home", () => {
  it("renders the homepage navigation, centered hero, and three primary actions", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    expect(html).toContain('aria-label="Homepage navigation"');
    expect(html).toContain("flex items-center justify-end px-6 sm:px-10");
    expect(html).not.toContain('aria-label="USA"');
    expect(html).toContain(">Review<");
    expect(html).toContain(
      'href="https://touchpoints.app.cloud.gov/touchpoints/2e76e855/submit"'
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("flex flex-1 flex-col px-6 sm:px-10");
    expect(html).toContain("flex flex-1 items-center justify-center");
    expect(html).toContain("font-bold uppercase");
    expect(html).toContain('aria-label="USA Goals"');
    expect(html).toContain("data-watercolor-conveyor");
    expect(html).toContain("data-depth-responsive");
    expect(html).toContain(">USA Goals<");
    expect(html).toContain("right-[0.18em] z-0 block bg-background");
    expect(html).toContain("right-[0.13em] top-[0.05em] z-0 block h-[0.32em] w-[0.07em] bg-background");
    expect(html).toContain("bottom-[0.24em] right-[0.13em] z-0 block h-[0.18em] w-[0.07em] bg-background");
    expect(html).toContain("[-webkit-text-stroke:clamp(0.25rem,0.55vw,0.625rem)_hsl(var(--background))]");
    expect(html).toContain("relative z-20 block overflow-hidden");
    const artworkImages = html.match(/src="\/artwork\//g) ?? [];
    expect(artworkImages.length).toBeGreaterThan(0);
    expect(html).toContain("w-[clamp(6.25rem,8.5vw,8.5rem)]");
    expect(html).toContain("gap-[clamp(2rem,5vw,6rem)]");
    expect(html).not.toContain("linear-gradient(to_right");
    expect(html).toContain("font-schoolbook");
    expect(html).toContain("The Great Experiment at work.");
    expect(html).toContain('href="/explore"');
    expect(html).toContain("flex h-full w-full flex-col items-center rounded-none bg-muted/60 px-5 pb-5 pt-7 text-center");
    expect(html).not.toContain("md:pb-[");
    expect(html.match(/class="rise-in h-full px-2 pt-2"/g)).toHaveLength(3);
    expect(html).toContain("-mx-6 w-[calc(100%+3rem)] border-t border-taupe-400/70 pb-16 sm:-mx-10 sm:w-[calc(100%+5rem)] md:-mt-16");
    expect(html).toContain("-mx-6 flex w-[calc(100%+3rem)] items-center justify-center overflow-hidden");
    expect(html).not.toContain("w-screen");
    expect(html).toContain("grid h-full w-full max-w-5xl grid-cols-1 gap-0 divide-y divide-taupe-400/70");
    expect(html).toContain("duration-200 hover:bg-white");
    expect(html.match(/mx-auto mb-4 flex size-9/g)).toHaveLength(3);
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
    expect(html.match(/block font-cond text-\[22px\] font-semibold leading-\[30px\]/g)).toHaveLength(3);
    expect(html).not.toContain("adipiscing elit.");
    expect(html).not.toContain("dolore magna aliqua.");
    expect(html).not.toContain("ullamco laboris.");
    expect(html.match(/mt-1 block max-w-sm text-\[15px\] leading-\[22px\] text-muted-foreground/g)).toHaveLength(3);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });
});
