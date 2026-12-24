import { describe, expect, it } from "vitest";

import { parseInlineNumberedList } from "./numbered-statement";

describe("parseInlineNumberedList", () => {
  it("parses a colon-led sequential list without splitting item prose", () => {
    const result = parseInlineNumberedList(
      "The Review Commission strives to be: " +
        "1. An adjudicative body recognized for being objective, fair, and respected. " +
        "2. An agency whose decisions clarify rights under the U.S. statute. " +
        "3. A model agency with effective processes; a qualified workforce; and modern systems. " +
        "4. An agency that values teamwork and service."
    );

    expect(result).toEqual({
      intro: "The Review Commission strives to be:",
      items: [
        "An adjudicative body recognized for being objective, fair, and respected.",
        "An agency whose decisions clarify rights under the U.S. statute.",
        "A model agency with effective processes; a qualified workforce; and modern systems.",
        "An agency that values teamwork and service.",
      ],
    });
  });

  it("supports period, closing-parenthesis, and parenthesized markers", () => {
    expect(
      parseInlineNumberedList("1. First item 2. Second item")?.items
    ).toEqual(["First item", "Second item"]);
    expect(
      parseInlineNumberedList("1) First item 2) Second item")?.items
    ).toEqual(["First item", "Second item"]);
    expect(
      parseInlineNumberedList("(1) First item (2) Second item")?.items
    ).toEqual(["First item", "Second item"]);
  });

  it.each([
    "The agency was established in 1978 and employs 140 people.",
    "Performance rose from 1.2 percent to 2.4 percent.",
    "Section 1. Scope. Section 2. Duties.",
    "Priorities: 1. One item only.",
    "Priorities: 1. First item 3. Third item.",
    "Priorities: 2. Second item 3. Third item.",
    "Priorities include 1. Service and 2. Stewardship.",
  ])("fails closed for non-list text: %s", (text) => {
    expect(parseInlineNumberedList(text)).toBeNull();
  });
});
