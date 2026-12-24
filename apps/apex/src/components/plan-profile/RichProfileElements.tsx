import type { StrategicPlanElement } from "@/api/client";

function compactWhitespace(value?: string | null): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

/**
 * Return the complete source-authored meaning of an element.
 *
 * Pattern extraction may split a long item into a short title plus a
 * description for navigation while retaining the exact, unsplit item in
 * `text_value`. The narrative UI must prefer that complete value. Older
 * records without `text_value` are reconstructed without repeating a title
 * that is already the opening of the description.
 */
export function semanticElementText(element: StrategicPlanElement): string {
  const exact = element.text_value?.trim();
  const title = element.title?.trim() || "";
  const description = element.description?.trim() || "";
  const legacyText = mergeTitleAndDescription(title, description);

  if (!exact) return legacyText;
  if (!legacyText) return exact;
  if (normalizeSemanticText(exact) === normalizeSemanticText(legacyText)) {
    return exact;
  }
  if (semanticTextContains(legacyText, exact)) return legacyText;
  if (semanticTextContains(exact, legacyText)) return exact;

  // An inconsistent legacy row may carry additional exact text alongside
  // independently sourced title/description fields. Preserve every distinct
  // part in source reading order instead of silently dropping one.
  const normalizedExact = normalizeSemanticText(exact);
  const normalizedTitle = normalizeSemanticText(title);
  return [
    title && !isSameOrOpening(normalizedExact, normalizedTitle) ? title : "",
    exact,
    description && !semanticTextContains(exact, description)
      ? description
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function mergeTitleAndDescription(title: string, description: string): string {
  if (!title) return description;
  if (!description) return title;
  const normalizedTitle = normalizeSemanticText(title);
  const normalizedDescription = normalizeSemanticText(description);
  if (isSameOrOpening(normalizedDescription, normalizedTitle)) {
    return description;
  }
  if (isSameOrOpening(normalizedTitle, normalizedDescription)) return title;
  return `${title}\n\n${description}`;
}

function isSameOrOpening(container: string, opening: string): boolean {
  if (!container || !opening) return false;
  return container === opening || container.startsWith(`${opening} `);
}

function semanticTextContains(container: string, possiblePart: string): boolean {
  if (!possiblePart) return true;
  const normalizedContainer = normalizeSemanticText(container);
  const normalizedPart = normalizeSemanticText(possiblePart);
  return Boolean(
    normalizedContainer &&
      normalizedPart &&
      normalizedContainer.includes(normalizedPart)
  );
}

export function normalizeSemanticText(value?: string | null): string {
  return (value || "")
    .normalize("NFKC")
    .replace(/\u00ad/g, "")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitValueStatement(value: string): {
  label?: string;
  statement: string;
} {
  const compact = compactWhitespace(value);
  const match = /^([^:]{1,60}):\s+(.+)$/.exec(compact);
  if (!match) return { statement: compact };
  return {
    label: match[1].trim(),
    statement: match[2].trim(),
  };
}

export function DocumentValuesList({ values }: { values?: string[] }) {
  const occurrences = new Map<string, number>();
  const entries = (values || []).flatMap((value) => {
    const parsed = splitValueStatement(value);
    if (!parsed.statement) return [];
    const occurrence = (occurrences.get(value) || 0) + 1;
    occurrences.set(value, occurrence);
    return [{ key: `${value}\u0000${occurrence}`, ...parsed }];
  });
  if (entries.length === 0) return null;

  return (
    <div>
      <h2 className="font-cond text-base font-semibold uppercase text-muted-foreground">
        Values
      </h2>
      <ul className="mt-2 space-y-3 text-sm leading-6 text-foreground">
        {entries.map((entry) => (
          <li key={entry.key}>
            {entry.label ? (
              <span className="font-semibold">{entry.label}: </span>
            ) : null}
            <span>{entry.statement}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StructuredElementList({
  elements,
  onOpen,
}: {
  elements: StrategicPlanElement[];
  onOpen: (element: StrategicPlanElement) => void;
}) {
  if (elements.length === 0) return null;

  return (
    <ul className="space-y-2 pl-2 text-sm leading-6 text-foreground">
      {elements.map((element) => {
        return (
          <li
            key={element.id}
            className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-2"
            data-element-type={element.element_type}
          >
            <span
              aria-hidden="true"
              className="mt-[0.62em] h-1.5 w-1.5 justify-self-center rounded-full bg-foreground"
            />
            <button
              type="button"
              className="min-w-0 text-left font-normal decoration-1 underline-offset-4 hover:underline"
              onClick={() => onOpen(element)}
            >
              {semanticElementText(element)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
