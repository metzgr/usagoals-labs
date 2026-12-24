import { describe, expect, it } from "vitest";

import type {
  PlanElementStakeholderRelation,
  Stakeholder,
} from "@/api/client";
import { isTreasuryFederalOrganization } from "./federal-organizations";

function stakeholder(
  overrides: Partial<Stakeholder> = {}
): Stakeholder {
  return {
    id: 1,
    name: "Example organization",
    stakeholder_type: "organization",
    ...overrides,
  };
}

function relation(role?: string): PlanElementStakeholderRelation {
  return {
    id: 1,
    document_id: 1624,
    stakeholder_id: 1,
    role,
  };
}

describe("isTreasuryFederalOrganization", () => {
  it.each(["lead", "support", "Lead", "SUPPORT"])(
    "keeps a generic Treasury organization with source role %s",
    (role) => {
      expect(
        isTreasuryFederalOrganization({
          stakeholder: stakeholder(),
          relations: [relation(role)],
        })
      ).toBe(true);
    }
  );

  it.each([
    "federal_agency",
    "office",
    "internal",
    "internal-office",
    "official",
    "legislative_body",
  ])("keeps the explicit federal type %s", (stakeholderType) => {
    expect(
      isTreasuryFederalOrganization({
        stakeholder: stakeholder({ stakeholder_type: stakeholderType }),
        relations: [relation("external_partner")],
      })
    ).toBe(true);
  });

  it("keeps an external partner linked to a federal agency record", () => {
    expect(
      isTreasuryFederalOrganization({
        stakeholder: stakeholder({ agency_id: 6 }),
        relations: [relation("external_partner")],
      })
    ).toBe(true);
  });

  it.each([
    ["organization", "external_partner"],
    ["external_group", "external_partner"],
    ["beneficiary", "beneficiary"],
    ["foreign_government", "external_partner"],
  ])(
    "excludes an unverified %s with role %s",
    (stakeholderType, role) => {
      expect(
        isTreasuryFederalOrganization({
          stakeholder: stakeholder({ stakeholder_type: stakeholderType }),
          relations: [relation(role)],
        })
      ).toBe(false);
    }
  );

  it("excludes an entry with no usable stakeholder metadata or relation", () => {
    expect(
      isTreasuryFederalOrganization({
        relations: [],
      })
    ).toBe(false);
  });
});
