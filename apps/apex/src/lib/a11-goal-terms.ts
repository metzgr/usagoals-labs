export type A11Part6Term =
  | "strategic_goal"
  | "agency_priority_goal"
  | "cross_agency_priority_goal";

export const A11_PART_6_FILTER_PLACEHOLDER = "Filter by A-11 Part 6 term";

/** The only user-facing mapping from the stored classification to A-11 jargon. */
export const A11_PART_6_TERM_LABELS = {
  strategic_goal: "Strategic Goal",
  agency_priority_goal: "Agency Priority Goal",
  cross_agency_priority_goal: "Cross-Agency Priority Goal",
} as const satisfies Record<A11Part6Term, string>;

export type A11Part6TermOption = {
  [Term in A11Part6Term]: {
    key: Term;
    label: (typeof A11_PART_6_TERM_LABELS)[Term];
  };
}[A11Part6Term];

export const A11_PART_6_TERM_OPTIONS = [
  { key: "strategic_goal", label: "Strategic Goal" },
  { key: "agency_priority_goal", label: "Agency Priority Goal" },
  { key: "cross_agency_priority_goal", label: "Cross-Agency Priority Goal" },
] satisfies A11Part6TermOption[];

const A11_PART_6_TERM_VALUES = new Set<A11Part6Term>(
  A11_PART_6_TERM_OPTIONS.map((option) => option.key)
);

export function parseA11Part6Term(value: string | null): A11Part6Term | undefined {
  if (!value || !A11_PART_6_TERM_VALUES.has(value as A11Part6Term)) return undefined;
  return value as A11Part6Term;
}
