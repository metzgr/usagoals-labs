import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { parseInlineNumberedList } from "@/lib/numbered-statement";

function sentenceBoundaries(text: string) {
  // A period preceded by another period is part of an ellipsis, not the end
  // of a sentence. Keep the existing acronym guard for text such as "U.S.".
  return [...text.matchAll(/(?<![A-Z.])[.!?](?=\s)/g)];
}

// Glue a trailing toggle to the statement's last word so it can never wrap
// onto a line of its own.
function withTail(content: string, tail: ReactNode) {
  if (!tail) return content;
  const breakIndex = content.lastIndexOf(" ");
  if (breakIndex < 0) {
    return (
      <span className="whitespace-nowrap">
        {content}
        {tail}
      </span>
    );
  }
  return (
    <>
      {content.slice(0, breakIndex + 1)}
      <span className="whitespace-nowrap">
        {content.slice(breakIndex + 1)}
        {tail}
      </span>
    </>
  );
}

// Paragraph renderer for captured narratives: the plan's own numbered and
// bulleted items get a marker column (item text aligns with the goals list
// rhythm); everything else is a plain paragraph. Inline numbered-list
// detection is opt-in for bounded statement fields such as mission/vision.
export function NarrativeParagraphs({
  text,
  trailing,
  detectInlineNumberedList = false,
}: {
  text: string;
  trailing?: ReactNode;
  detectInlineNumberedList?: boolean;
}) {
  const numberedList = detectInlineNumberedList
    ? parseInlineNumberedList(text)
    : null;
  if (numberedList) {
    return (
      <>
        {numberedList.intro ? <p>{numberedList.intro}</p> : null}
        <ol
          data-numbered-statement
          className={cn(
            "list-decimal space-y-2 pl-8",
            numberedList.intro && "mt-3"
          )}
        >
          {numberedList.items.map((item, index) => (
            <li key={`${index}:${item}`} className="pl-1">
              {withTail(
                item,
                trailing && index === numberedList.items.length - 1
                  ? trailing
                  : null
              )}
            </li>
          ))}
        </ol>
      </>
    );
  }

  const paragraphs = text.split(/\n\n+/);
  return (
    <>
      {paragraphs.map((paragraph, index) => {
        const item = paragraph.match(/^(\d+[.)]|[•▪‣◦])\s+([\s\S]*)$/);
        const tail = trailing && index === paragraphs.length - 1 ? trailing : null;
        return item ? (
          <p key={index} className="mt-2 flex first:mt-0">
            <span className="w-9 shrink-0 pl-2">{item[1]}</span>
            <span className="min-w-0 flex-1">{withTail(item[2], tail)}</span>
          </p>
        ) : (
          <p key={index} className="mt-3 first:mt-0">
            {withTail(paragraph, tail)}
          </p>
        );
      })}
    </>
  );
}

// Long narratives (essay-style plans can't be length-controlled) truncate at
// a sentence boundary with a More/Less toggle so they don't push the rest of
// the page down.
export function TruncatedNarrative({
  text,
  className,
  limit = 700,
  truncate = true,
  toggleClassName,
  firstSentenceOnly = false,
}: {
  text: string;
  className?: string;
  limit?: number;
  /** When the page has no other content there's nothing to push down —
      show the full text with no More/Less. */
  truncate?: boolean;
  toggleClassName?: string;
  /** Collapse to the opening sentences (dense list contexts). */
  firstSentenceOnly?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  // Opening-sentences mode: cut after the second sentence end (skipping
  // acronym periods like "U.S.").
  let sentenceEndIndex: number | null = null;
  if (firstSentenceOnly) {
    const ends = sentenceBoundaries(text);
    const second = ends[1] ?? ends[0];
    sentenceEndIndex = second && second.index != null ? second.index + 1 : null;
  }
  // Standard mode additionally caps the collapsed preview at four sentences,
  // whichever cut (char limit / paragraph break / sentence cap) comes first.
  const boundaries = firstSentenceOnly ? [] : sentenceBoundaries(text);
  const fourthSentenceEnd =
    boundaries[3]?.index != null ? boundaries[3].index! + 1 : null;
  const truncatable =
    truncate &&
    (sentenceEndIndex != null
      ? text.length > sentenceEndIndex + 1
      : text.length > limit ||
        (fourthSentenceEnd != null && text.length > fourthSentenceEnd + 1));
  let display = text;
  if (truncatable && !expanded) {
    if (sentenceEndIndex != null) {
      display = text.slice(0, sentenceEndIndex);
    } else {
      const slice = text.slice(0, limit);
      // Never let the collapsed preview span a paragraph break — More marks
      // the break and everything after it.
      const paragraphBreak = slice.search(/\n\n+/);
      if (paragraphBreak > 0) {
        display = slice.slice(0, paragraphBreak);
      } else {
        const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf(".\n"));
        display = sentenceEnd > 200 ? slice.slice(0, sentenceEnd + 1) : slice;
      }
      if (fourthSentenceEnd != null && fourthSentenceEnd < display.length) {
        display = text.slice(0, fourthSentenceEnd);
      }
    }
  }
  // The toggle rides the end of the last visible sentence — smaller,
  // semibold, always sans/upright even inside serif italic narratives.
  const toggle = truncatable ? (
    <button
      type="button"
      className={cn(
        "ml-1.5 text-xs font-sans font-semibold not-italic text-muted-foreground decoration-1 underline-offset-4 hover:underline",
        toggleClassName
      )}
      onClick={() => setExpanded((value) => !value)}
    >
      {expanded ? "Less" : "More…"}
    </button>
  ) : null;
  return (
    <div className={className}>
      <NarrativeParagraphs text={display} trailing={toggle} />
    </div>
  );
}
