import { describe, expect, it } from "vitest";

import { pluralizeLabel } from "./goal-labels";

describe("pluralizeLabel", () => {
  it("pluralizes collaboration section labels", () => {
    expect(pluralizeLabel("External Collaboration")).toBe("External Collaborations");
  });

  it("preserves collaboration labels that are already plural", () => {
    expect(pluralizeLabel("External Collaborations")).toBe("External Collaborations");
  });
});
