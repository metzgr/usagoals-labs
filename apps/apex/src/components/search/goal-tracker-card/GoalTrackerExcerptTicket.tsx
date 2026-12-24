import { Fragment } from "react";
import { Link } from "react-router-dom";

import { CursorTooltip } from "@/components/ui/cursor-tooltip";
import { equivalentSearchText, searchHighlightRegex } from "@/lib/search-text";

export type GoalTrackerExcerpt = {
  id: string;
  text: string;
  parentTitle: string;
  href: string;
};

function GoldHighlightedText({ text, highlight }: { text: string; highlight: string }) {
  const needle = highlight.trim();
  if (!needle) return <>{text}</>;
  const parts = text.split(searchHighlightRegex(needle));
  return (
    <>
      {parts.map((part, index) =>
        equivalentSearchText(part, needle) ? (
          <mark key={`${part}-${index}`} className="rounded-sm bg-[#d2bd7d] px-0.5 text-foreground">
            {part}
          </mark>
        ) : (
          <Fragment key={`${part}-${index}`}>{part}</Fragment>
        )
      )}
    </>
  );
}

/** One excerpt: a simple rounded box with its structural label and the text. */
export function GoalTrackerExcerptTicket({
  excerpt,
  query,
}: {
  excerpt: GoalTrackerExcerpt;
  query: string;
}) {
  return (
    <CursorTooltip content="Go to excerpt" className="border-card">
      {(triggerProps) => (
        <Link
          to={excerpt.href}
          aria-label={`Open excerpt from ${excerpt.parentTitle}`}
          className="block rounded-md bg-card px-4 py-3 shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          {...triggerProps}
        >
          <div className="truncate font-cond text-[11px] font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            <span className="block truncate" title={excerpt.parentTitle}>
              {excerpt.parentTitle}
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-5 text-foreground">
            <GoldHighlightedText text={excerpt.text} highlight={query} />
          </p>
        </Link>
      )}
    </CursorTooltip>
  );
}
