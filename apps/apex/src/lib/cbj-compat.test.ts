import { describe, expect, it } from "vitest";

import { legacyCbjExplorePath } from "./cbj-compat";

describe("legacy CBJ routes", () => {
  it("redirects the workspace to the plan catalog", () => {
    expect(legacyCbjExplorePath()).toBe("/explore?type=plans");
  });

  it("retains a valid agency scope without guessing an anchor plan", () => {
    expect(legacyCbjExplorePath("17")).toBe("/explore?type=plans&agency=17");
    expect(legacyCbjExplorePath("not-an-id")).toBe("/explore?type=plans");
  });
});
