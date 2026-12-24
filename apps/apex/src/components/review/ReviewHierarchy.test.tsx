import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Goal } from "@/api/client";
import { ReviewHierarchy } from "./ReviewHierarchy";

describe("ReviewHierarchy attached goals", () => {
  it("renders an attached goal once, after its parent element and a separator", () => {
    const root: Goal = {
      id: 1,
      number: "1",
      title: "Root outcome",
      objectives: [
        {
          id: 2,
          goal_id: 1,
          number: "1.1",
          title: "Improve delivery",
          measures: [],
          plan_elements: [
            {
              id: 3,
              document_id: 10,
              objective_id: 2,
              element_type: "subgoal",
              agency_label: "Performance Goal",
              title: "Faster service",
              measures: [],
            },
          ],
        },
      ],
    };
    const attached: Goal = {
      id: 4,
      number: "1.1.1",
      title: "Resolve cases within the target window",
      alias: "Priority Result",
      parent_plan_element_id: 3,
      measures: [{ id: 5, goal_id: 4, name: "Cases resolved on time" }],
      objectives: [],
    };

    const markup = renderToStaticMarkup(
      <ReviewHierarchy goals={[root, attached]} onSelect={() => undefined} />
    );

    expect(markup.match(/Resolve cases within the target window/g)).toHaveLength(1);
    expect(markup).toContain('data-attached-goals="true"');
    expect(markup).toContain("Priority Result");
    expect(markup.indexOf("Faster service")).toBeLessThan(
      markup.indexOf("Resolve cases within the target window")
    );
    expect(markup).toMatch(/class="[^"]*border-t[^"]*" data-attached-goals="true"/);
  });
});
