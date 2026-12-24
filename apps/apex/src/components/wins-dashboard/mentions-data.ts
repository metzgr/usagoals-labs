import type { PressReleaseWinItem } from "@/api/client";

// Alias -> canonical display name. Keys are matched lowercase after
// trimming; aliases collapse spelling variants of the SAME place so their
// counts merge. Grown as new names surface in the data.
const ALIASES: Record<string, string> = {
  usa: "United States",
  "u.s.": "United States",
  "u.s.a.": "United States",
  "united states of america": "United States",
  america: "United States",
  // Federal press-release corpus: bare "Washington" is the capital.
  washington: "Washington, D.C.",
  "washington, dc": "Washington, D.C.",
  "washington dc": "Washington, D.C.",
  "washington d.c.": "Washington, D.C.",
  dc: "Washington, D.C.",
  "district of columbia": "Washington, D.C.",
  uae: "United Arab Emirates",
  "türkiye": "Turkey",
  turkiye: "Turkey",
  "people's republic of china": "China",
  "people’s republic of china": "China",
  prc: "China",
  "bosnia & herzegovina": "Bosnia and Herzegovina",
  "austin texas": "Austin, TX",
  "austin, texas": "Austin, TX",
  "eastern drc": "Democratic Republic of the Congo",
  drc: "Democratic Republic of the Congo",
  "southern district of florida": "Florida",
  "dandridge, tennessee": "Dandridge, TN",
};

// Real mentions with no sensible place on a chart.
const EXCLUDED = new Set([
  "global",
  "worldwide",
  "international",
  "nationwide",
  "international arena",
  "g10 countries",
  "states and territories",
]);

// Canonical US locality -> state tile. The national-level "United States"
// deliberately has no entry: the grid map is for specific localities.
const LOCALITY_STATE: Record<string, string> = {
  "Washington, D.C.": "DC",
  "Austin, TX": "TX",
  "South Texas": "TX",
  "U.S. Southern Border": "TX",
  Texas: "TX",
  Florida: "FL",
  California: "CA",
  Oregon: "OR",
  "New York": "NY",
  Tennessee: "TN",
  "Dandridge, TN": "TN",
  Ohio: "OH",
  "Columbia, South Carolina": "SC",
};

export function canonicalizeGeography(raw: string): string {
  const key = raw.trim().toLowerCase();
  return ALIASES[key] ?? raw.trim();
}

export function isExcludedGeography(name: string): boolean {
  return EXCLUDED.has(name.toLowerCase());
}

export function stateForGeography(name: string): string | null {
  return LOCALITY_STATE[name] ?? null;
}

/**
 * Count = number of win rows mentioning the canonical name; a win listing
 * both "USA" and "United States" contributes 1 to United States.
 */
export function countMentions(
  wins: PressReleaseWinItem[],
  pick: (win: PressReleaseWinItem) => string[],
  canonicalize: (raw: string) => string = (value) => value.trim()
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const win of wins) {
    const seen = new Set(pick(win).map(canonicalize).filter(Boolean));
    for (const name of seen) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
}
