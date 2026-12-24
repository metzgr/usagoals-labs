import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  NarrativeParagraphs,
  TruncatedNarrative,
} from "./TruncatedNarrative";

function renderedText(markup: string) {
  return markup.replace(/<[^>]+>/g, "");
}

describe("TruncatedNarrative sentence boundaries", () => {
  it("shows the full narrative when no following content needs room", () => {
    const text =
      "The first sentence introduces the work. " +
      "The second adds context. " +
      "The third explains the stakes. " +
      "The fourth describes the approach. " +
      "The fifth sentence must remain visible.";
    const html = renderToStaticMarkup(
      <TruncatedNarrative text={text} truncate={false} />
    );
    const rendered = renderedText(html);

    expect(rendered).toContain("The fifth sentence must remain visible.");
    expect(rendered).not.toContain("More…");
  });

  it("does not treat an ellipsis followed by a space as a sentence end", () => {
    const html = renderToStaticMarkup(
      <TruncatedNarrative
        firstSentenceOnly
        text={
          "The agency pauses... without ending the thought. " +
          "A second sentence follows. A third sentence stays hidden."
        }
      />
    );
    const text = renderedText(html);

    expect(text).toContain("without ending the thought.");
    expect(text).toContain("A second sentence follows.");
    expect(text).not.toContain("A third sentence stays hidden.");
    expect(text).toContain("More…");
    expect(html).toContain(
      "decoration-1 underline-offset-4 hover:underline"
    );
  });

  it("keeps the short NEA quote and attribution fully visible", () => {
    const html = renderToStaticMarkup(
      <TruncatedNarrative
        firstSentenceOnly
        text={
          "“The arts... belong to all the people of the United States.”\n\n" +
          "— National Foundation on the Arts and the Humanities Act of 1965"
        }
      />
    );
    const text = renderedText(html);

    expect(text).toContain("belong to all the people of the United States.");
    expect(text).toContain(
      "National Foundation on the Arts and the Humanities Act of 1965"
    );
    expect(text).not.toContain("More…");
  });
});

describe("NarrativeParagraphs inline numbered lists", () => {
  const statement =
    "The agency strives to be: " +
    "1. Objective and fair. " +
    "2. Prompt and professional. " +
    "3. Responsible stewards.";

  it("renders an opted-in sequence as one semantic ordered list", () => {
    const html = renderToStaticMarkup(
      <NarrativeParagraphs text={statement} detectInlineNumberedList />
    );

    expect(html).toContain("<p>The agency strives to be:</p>");
    expect(html).toContain("<ol");
    expect(html).toContain("data-numbered-statement");
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html).toContain("<li");
    expect(html).toContain("Objective and fair.");
    expect(html).not.toContain(">1. Objective");
  });

  it("preserves the source as prose when inline detection is not requested", () => {
    const html = renderToStaticMarkup(
      <NarrativeParagraphs text={statement} />
    );

    expect(html).not.toContain("<ol");
    expect(html).toContain("1. Objective and fair.");
  });
});
