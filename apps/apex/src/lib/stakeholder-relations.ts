import type { Objective, PlanElementStakeholderRelation } from "@/api/client";

export const TREASURY_OFFICE_ALIASES: Record<string, string> = {
  "alcohol and tobacco tax and trade bureau": "TTB",
  "bureau of the fiscal service": "BFS",
  "departmental offices": "DO",
  "domestic finance": "DF",
  "economic policy": "EP",
  "financial crimes enforcement network": "FinCEN",
  "internal revenue service": "IRS",
  "international affairs": "IA",
  "office of consumer policy": "OCP",
  "office of general counsel": "OGC",
  "office of legislative affairs": "LA",
  "office of public affairs": "PA",
  "office of the chief information officer": "OCIO",
  "office of the comptroller of the currency": "OCC",
  "tax policy": "OTP",
  "terrorism and financial intelligence": "TFI",
};

export function normalized(value?: string | number | null) {
  return String(value ?? "").trim().toLowerCase();
}

export function relationAbbreviation(relation: PlanElementStakeholderRelation) {
  const abbreviation = relation.stakeholder?.abbreviation?.trim();
  // This field is canonical, persisted data — trust common government forms
  // such as OUSW(P&R), OUSW(C)/CFO, and DoW CIO. The older all-caps token
  // check rejected these and split one stakeholder into multiple UI nodes
  // based on whichever raw mention happened to appear on a relation.
  if (abbreviation && abbreviation.length <= 32) return abbreviation;

  const mention = (relation.mention_text || relation.stakeholder?.name || "").trim();
  const aliasSource = normalized(`${mention} ${relation.stakeholder?.name || ""}`);
  for (const [phrase, alias] of Object.entries(TREASURY_OFFICE_ALIASES)) {
    if (aliasSource.includes(phrase)) return alias;
  }

  const leading = mention.match(/^([A-Z0-9&/.-]{2,12})(?:\s|,|\(|$)/);
  // A token ending in "." with more words after it is a prefix like "U.S."
  // in "U.S. Trade Representative", not an acronym.
  if (
    leading &&
    leading[1].toLowerCase() !== "all" &&
    !(leading[1].endsWith(".") && mention.length > leading[1].length)
  )
    return leading[1];

  const parenthetical = mention.match(/\(([A-Z][A-Za-z0-9&/.-]{1,12})\)/);
  return parenthetical?.[1];
}

export function relationName(relation: PlanElementStakeholderRelation) {
  return relationAbbreviation(relation) || relation.stakeholder?.name || relation.mention_text || "Unknown";
}

export function relationLabel(relation: PlanElementStakeholderRelation) {
  const abbreviation = relationAbbreviation(relation);
  const stakeholder = relation.stakeholder;
  if (abbreviation && stakeholder?.name && !normalized(stakeholder.name).startsWith(normalized(abbreviation))) {
    return `${abbreviation} - ${stakeholder.name}`;
  }
  return stakeholder?.name || abbreviation || relation.mention_text || "Unknown";
}

export function relationKey(relation: PlanElementStakeholderRelation) {
  return normalized(
    relation.stakeholder?.abbreviation ||
      relation.stakeholder?.name ||
      relationAbbreviation(relation) ||
      relation.mention_text
  );
}

export function directRelationsForObjective(objective: Objective) {
  return ((objective as Objective & { stakeholder_relations?: PlanElementStakeholderRelation[] })
    .stakeholder_relations || []);
}
