export interface InlineNumberedList {
  intro: string;
  items: string[];
}

interface NumberedMarker {
  ordinal: number;
  start: number;
  contentStart: number;
}

/**
 * Parse a source-authored inline Arabic list without treating ordinary
 * numerals, years, decimals, or legal references as structure.
 *
 * A list must begin at the start of the statement or after a colon-led
 * preamble, contain at least two items, and follow the exact 1, 2, … sequence.
 * Supported source markers are `1.`, `1)`, and `(1)`.
 */
export function parseInlineNumberedList(
  value: string
): InlineNumberedList | null {
  const text = value.trim();
  if (!text) return null;

  const markers: NumberedMarker[] = [];
  const pattern =
    /(^|\s)(?:\((\d{1,2})\)|(\d{1,2})[.)])\s+(?=\S)/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const ordinal = Number(match[2] || match[3]);
    markers.push({
      ordinal,
      start: match.index + match[1].length,
      contentStart: pattern.lastIndex,
    });
  }

  if (markers.length < 2 || markers[0].ordinal !== 1) return null;
  if (markers.some((marker, index) => marker.ordinal !== index + 1)) {
    return null;
  }

  const intro = text.slice(0, markers[0].start).trim();
  if (intro && !intro.endsWith(":")) return null;

  const items = markers.map((marker, index) =>
    text
      .slice(
        marker.contentStart,
        markers[index + 1]?.start ?? text.length
      )
      .trim()
  );
  if (items.some((item) => !item)) return null;

  return { intro, items };
}
