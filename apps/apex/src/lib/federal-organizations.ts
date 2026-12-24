import type {
  PlanElementStakeholderRelation,
  Stakeholder,
} from "@/api/client";

const FEDERAL_STAKEHOLDER_TYPES = new Set([
  "federal_agency",
  "office",
  "internal",
  "internal_office",
  "official",
  "legislative_body",
]);

function normalizedToken(value?: string | null) {
  return (value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/**
 * Fail-closed federal scope for Treasury's organization chart.
 *
 * Most Treasury bureaus in the current plan are still typed generically as
 * `organization`, but the source explicitly assigns every internal unit a
 * lead or support role. Agency links and specific stakeholder types identify
 * additional federal partners. Ambiguous external organizations stay out
 * until their metadata is normalized.
 */
export function isTreasuryFederalOrganization({
  stakeholder,
  relations,
}: {
  stakeholder?: Stakeholder;
  relations: PlanElementStakeholderRelation[];
}) {
  if (
    FEDERAL_STAKEHOLDER_TYPES.has(
      normalizedToken(stakeholder?.stakeholder_type)
    )
  ) {
    return true;
  }
  if (stakeholder?.agency_id != null) return true;

  return relations.some((relation) => {
    const role = normalizedToken(relation.role);
    return role === "lead" || role === "support";
  });
}
