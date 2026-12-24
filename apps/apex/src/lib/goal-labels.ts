import type { Goal } from "@/api/client";

// The goal tier's own noun, read from the evidence heading — NDCS calls its
// goals "Chapters", the AI Action Plan "Pillars" (Roman-numbered); everyone
// else says "Goal".
export function goalTierLabel(goal: Goal | undefined): string {
  const match = goal?.source_heading?.match(/^([A-Z][a-z]+)\s+(\d|[IVXLC]+\b)/);
  return match && match[1] !== "Goal" ? match[1] : "Goal";
}

export function cleanGoalNumber(number?: string) {
  return number?.replace(/^goal\s*/i, "").trim() || "";
}

const PLURALIZABLE_NOUNS = new Set([
  "question", "goal", "statement", "initiative", "strategy", "measure",
  "outcome", "priority", "action", "objective", "indicator", "program",
  "project", "effort", "tactic", "method", "approach", "component", "item", "chapter",
  "agency", "organization", "factor", "alignment", "milestone", "target", "value",
  "collaboration",
]);

export function pluralizeLabel(word: string): string {
  // Section-heading labels like "How We Succeed" don't pluralize — only
  // pluralize when the label ends in a known concept noun.
  const parts = word.split(" ");
  const last = parts[parts.length - 1];
  if (parts.length > 1 && !PLURALIZABLE_NOUNS.has(last.toLowerCase())) return word;
  if (/[^aeiou]y$/i.test(last)) return [...parts.slice(0, -1), last.replace(/y$/i, "ies")].join(" ");
  if (/s$/i.test(last)) return word;
  return [...parts.slice(0, -1), `${last}s`].join(" ");
}
