import type { Document } from "@/api/client";
import { NarrativeParagraphs } from "@/components/narrative/TruncatedNarrative";
import { Badge } from "@/components/ui/badge";
import type { ReviewSelection } from "@/components/review/ReviewHierarchy";

function renderContextBody(text: string) {
  return (
    <div className="max-w-4xl text-sm leading-6 text-foreground">
      <NarrativeParagraphs text={text} detectInlineNumberedList />
    </div>
  );
}

function ContextCard({
  label,
  pages,
  content,
  onSelect,
}: {
  label: string;
  pages?: number[];
  content: React.ReactNode;
  onSelect?: () => void;
}) {
  const interactiveProps = onSelect
    ? {
        role: "button" as const,
        tabIndex: 0,
        onClick: onSelect,
        onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect();
          }
        },
      }
    : {};

  return (
    <div className="overflow-hidden rounded-xl border bg-card/80">
      <div className="p-2">
        <div
          className="w-full rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/60"
          {...interactiveProps}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">{label}</div>
            {pages && pages.length > 0 ? (
              <div className="flex flex-wrap justify-end gap-2">
                {pages.map((page) => (
                  <Badge key={`${label}-${page}`} variant="outline" className="shrink-0 whitespace-nowrap leading-none">
                    p. {page}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
          <div className="mt-3">{content}</div>
        </div>
      </div>
    </div>
  );
}

function contextSelection(
  label: string,
  text: string,
  pages: number[] | undefined,
  highlightText?: string
): ReviewSelection {
  return {
    title: text,
    sourcePage: pages && pages.length > 0 ? pages[0] : undefined,
    highlightText: highlightText || text || label,
  };
}

export function ReviewDocumentContext({
  document,
  onSelect,
}: {
  document: Document;
  onSelect: (selection: ReviewSelection) => void;
}) {
  const values = document.values || [];
  const cards: React.ReactNode[] = [];

  if (document.mission) {
    cards.push(
      <ContextCard
        key="mission"
        label="Mission"
        pages={document.mission_page ? [document.mission_page] : []}
        content={renderContextBody(document.mission)}
        onSelect={() =>
          onSelect(
            contextSelection(
              "Mission",
              document.mission as string,
              document.mission_page ? [document.mission_page] : [],
              document.mission as string
            )
          )
        }
      />
    );
  }

  if (document.vision) {
    cards.push(
      <ContextCard
        key="vision"
        label="Vision"
        pages={document.vision_page ? [document.vision_page] : []}
        content={renderContextBody(document.vision)}
        onSelect={() =>
          onSelect(
            contextSelection(
              "Vision",
              document.vision as string,
              document.vision_page ? [document.vision_page] : [],
              document.vision as string
            )
          )
        }
      />
    );
  }

  if (values.length > 0) {
    cards.push(
      <ContextCard
        key="values"
        label="Values"
        pages={document.values_pages || []}
        content={
          <div className="flex flex-wrap gap-2">
            {values.map((value) => (
              <Badge key={value} variant="secondary" className="rounded-full">
                {value}
              </Badge>
            ))}
          </div>
        }
        onSelect={() =>
          onSelect(
            contextSelection(
              "Values",
              values.join(" • "),
              document.values_pages || [],
              values[0] || "Values"
            )
          )
        }
      />
    );
  }

  if (cards.length === 0) return null;

  return <div className="space-y-4">{cards}</div>;
}
