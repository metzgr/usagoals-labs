// GENERATED FILE — do not edit by hand.
// Source of truth: backend/services/plan_concepts.py
// Regenerate: python scripts/export_plan_concepts.py

export type SlotCategory = "plan_element" | "stakeholder_role";
export type AttachLevel =
  | "document"
  | "goal"
  | "objective"
  | "sub_objective"
  | "narrative_section";

export interface SlotConfig {
  key: string;
  metaLabel: string;
  description: string;
  category: SlotCategory;
  jargonHints: string[];
  attachesTo: AttachLevel[];
  hierarchical: boolean;
  carriesMeasures: boolean;
  cardinality: "one" | "many";
  render: { lane?: string; component?: string; weight?: string };
}

export const PLAN_CONCEPTS: SlotConfig[] = [
  {
    "key": "narrative_section",
    "metaLabel": "Narrative sections",
    "description": "A neutral source section under an explicit standalone heading, captured with that heading's exact label and only the content bounded by it; the section may describe any source-authored topic without asserting a relationship the document does not state.",
    "category": "plan_element",
    "jargonHints": [
      "Message from the Chair",
      "Foreword",
      "Agency Overview",
      "About the Agency",
      "Stakeholder Engagement",
      "Organization of the Plan",
      "Alignment"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": true,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "narrative",
      "component": "Prose",
      "weight": "secondary"
    }
  },
  {
    "key": "narrative_item",
    "metaLabel": "Narrative items",
    "description": "An ordered, literal bullet or item printed beneath a captured narrative section; preserve its source wording and do not infer relationships, classifications, or meaning beyond the text.",
    "category": "plan_element",
    "jargonHints": [],
    "attachesTo": [
      "narrative_section"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "narrative",
      "component": "List",
      "weight": "secondary"
    }
  },
  {
    "key": "objective_statement",
    "metaLabel": "Objective statements",
    "description": "A fuller restatement or framing of an objective, distinct from its short heading.",
    "category": "plan_element",
    "jargonHints": [
      "Objective Statement",
      "Objective Summary",
      "What We Will Do"
    ],
    "attachesTo": [
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "one",
    "render": {
      "lane": "narrative",
      "component": "Prose",
      "weight": "secondary"
    }
  },
  {
    "key": "sub_objective",
    "metaLabel": "Sub-objectives",
    "description": "A nested layer beneath an objective describing how it is pursued. The plan's most granular committed unit of action. Some plans group sub-objectives under higher-order section headers; that grouping is carried on each element's `category` (mirror of goal_category), not as a separate element. The narrative often states how many there are ('four strategies') — the count matches the sub-objectives, not the grouping headers.",
    "category": "plan_element",
    "jargonHints": [
      "Strategy",
      "Action",
      "Action Item",
      "Initiative",
      "Approach",
      "Key Effort",
      "Tactic",
      "Method"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective"
    ],
    "hierarchical": true,
    "carriesMeasures": true,
    "cardinality": "many",
    "render": {
      "lane": "structure",
      "component": "NestedList",
      "weight": "primary"
    }
  },
  {
    "key": "subgoal",
    "metaLabel": "Sub-goals",
    "description": "A goal-like, often measurable result commitment at the plan level or nested beneath a goal or objective — e.g. a performance goal. Distinct from a sub-objective (which describes how work is pursued): a sub-goal states a committed result and may carry its own indicators.",
    "category": "plan_element",
    "jargonHints": [
      "Performance Goal",
      "Annual Performance Goal",
      "Sub-goal",
      "Strategy Goal",
      "Stewardship Objective"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective"
    ],
    "hierarchical": true,
    "carriesMeasures": true,
    "cardinality": "many",
    "render": {
      "lane": "structure",
      "component": "CardList",
      "weight": "primary"
    }
  },
  {
    "key": "desired_outcome",
    "metaLabel": "Desired outcomes",
    "description": "A described end-state or result the plan intends to achieve (qualitative, not a numeric target).",
    "category": "plan_element",
    "jargonHints": [
      "Desired Outcome",
      "Intended Result",
      "Outcome",
      "Result",
      "Impact"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "structure",
      "component": "List",
      "weight": "secondary"
    }
  },
  {
    "key": "target_statement",
    "metaLabel": "Target statements",
    "description": "A source-declared target kept as a standalone statement when the document does not map it unambiguously to one performance indicator. When the source does provide that mapping, store the target as a measurement instance instead.",
    "category": "plan_element",
    "jargonHints": [
      "Target",
      "Target Statement",
      "Performance Target",
      "FY Target"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "evidence",
      "component": "List",
      "weight": "primary"
    }
  },
  {
    "key": "why_statement",
    "metaLabel": "Why it matters",
    "description": "Narrative explaining the importance, rationale, or stakes of a goal or objective.",
    "category": "plan_element",
    "jargonHints": [
      "Why Does it Matter?",
      "Why It Matters",
      "Rationale",
      "Background",
      "Context"
    ],
    "attachesTo": [
      "goal",
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "one",
    "render": {
      "lane": "narrative",
      "component": "Prose",
      "weight": "secondary"
    }
  },
  {
    "key": "how_statement",
    "metaLabel": "How we get there",
    "description": "Narrative or bullets stating the approach an objective will take — the counterpart to the why statement. Distinct from sub-objectives (named committed units of action): a how statement describes method in prose/bullets without naming a program. Use this slot only when the source explicitly labels the section as How or an equivalent approach heading; prose under another declared header stays with that source-labeled concept.",
    "category": "plan_element",
    "jargonHints": [
      "How",
      "How We Succeed",
      "How We Get There",
      "Approach",
      "Our Approach",
      "Key Principle"
    ],
    "attachesTo": [
      "goal",
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "narrative",
      "component": "List",
      "weight": "secondary"
    }
  },
  {
    "key": "external_factor",
    "metaLabel": "External factors",
    "description": "A source-declared condition outside the agency's direct control that may affect delivery of a goal, objective, or plan.",
    "category": "plan_element",
    "jargonHints": [
      "External Factor",
      "External Factors",
      "Major Challenge",
      "Major Challenges"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "narrative",
      "component": "List",
      "weight": "secondary"
    }
  },
  {
    "key": "learning_agenda_question",
    "metaLabel": "Questions",
    "description": "An evidence-building or research question the agency commits to investigating. May live at the PLAN level (no goal/objective home, e.g. NSF's strategic learning agenda appendix); sub-questions self-nest as children via parent_element_id — the item numbering is internal to the question set, not a goal reference.",
    "category": "plan_element",
    "jargonHints": [
      "Learning Agenda",
      "Research Question",
      "Evidence Question",
      "Key Question",
      "Priority Question",
      "Strategic Learning Goal"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "evidence",
      "component": "QuestionList",
      "weight": "secondary"
    }
  },
  {
    "key": "callout",
    "metaLabel": "Callouts",
    "description": "Boxed sidebar content the plan visually breaks out of the main narrative — what's IN the box, captured verbatim. Analytic tags (human_impact, case_study) live in `tags` — multi-label, possibly empty, and AI-inferred with provenance in inferred_fields.",
    "category": "plan_element",
    "jargonHints": [
      "Text Box",
      "Success Story",
      "Case Study",
      "Spotlight",
      "In Focus",
      "Sidebar"
    ],
    "attachesTo": [
      "document",
      "goal",
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "narrative",
      "component": "CardCallout",
      "weight": "secondary"
    }
  },
  {
    "key": "critical_initiative",
    "metaLabel": "Initiatives, programs & projects",
    "description": "A named initiative, program, project, or flagship effort the plan identifies as contributing or critical to delivery. Store the source's noun in agency_label and its canonical subtype in initiative_type.",
    "category": "plan_element",
    "jargonHints": [
      "Critical Programs and Projects",
      "Key Initiative",
      "Flagship Program",
      "Major Project",
      "Priority Program",
      "Contributing Program",
      "Contributing Initiative"
    ],
    "attachesTo": [
      "goal",
      "objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "structure",
      "component": "CardList",
      "weight": "secondary"
    }
  },
  {
    "key": "external_collaboration",
    "metaLabel": "External collaborations",
    "description": "A source-declared collaboration, joint initiative, or delivery arrangement with organizations outside the agency. Preserve the collaboration as a plan element; record each explicitly named organization as an external-partner relation on that element.",
    "category": "plan_element",
    "jargonHints": [
      "External Collaboration",
      "External Collaborations",
      "Joint Initiative",
      "Interagency Collaboration"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": true,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "CardList",
      "weight": "secondary"
    }
  },
  {
    "key": "lead",
    "metaLabel": "Leads",
    "description": "The organization accountable for leading the work.",
    "category": "stakeholder_role",
    "jargonHints": [
      "Lead",
      "Owner",
      "Responsible Office",
      "Accountable Office"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "OrgChips",
      "weight": "primary"
    }
  },
  {
    "key": "support",
    "metaLabel": "Supporting offices",
    "description": "An internal organization that supports or contributes to the work.",
    "category": "stakeholder_role",
    "jargonHints": [
      "Support",
      "Supporting Office",
      "Contributor",
      "Partner Office"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "OrgChips",
      "weight": "secondary"
    }
  },
  {
    "key": "external_partner",
    "metaLabel": "External partners",
    "description": "An organization outside the agency that partners on the work.",
    "category": "stakeholder_role",
    "jargonHints": [
      "External Partner",
      "Partner",
      "Interagency Partner",
      "Stakeholder"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "OrgChips",
      "weight": "secondary"
    }
  },
  {
    "key": "beneficiary",
    "metaLabel": "Beneficiaries",
    "description": "A group the work is intended to benefit or serve.",
    "category": "stakeholder_role",
    "jargonHints": [
      "Beneficiary",
      "Served Population",
      "Customer",
      "Constituency"
    ],
    "attachesTo": [
      "goal",
      "objective",
      "sub_objective"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "OrgChips",
      "weight": "secondary"
    }
  },
  {
    "key": "component",
    "metaLabel": "Organizational components",
    "description": "An internal office, division, or unit that the plan explicitly lists as part of the agency's organizational structure.",
    "category": "stakeholder_role",
    "jargonHints": [
      "Organizational Component",
      "Office",
      "Division",
      "Unit"
    ],
    "attachesTo": [
      "document"
    ],
    "hierarchical": false,
    "carriesMeasures": false,
    "cardinality": "many",
    "render": {
      "lane": "network",
      "component": "OrgChips",
      "weight": "secondary"
    }
  }
];

export const PLAN_CONCEPTS_BY_KEY: Record<string, SlotConfig> =
  Object.fromEntries(PLAN_CONCEPTS.map((s) => [s.key, s]));

export const PLAN_ELEMENT_SLOTS = PLAN_CONCEPTS.filter(
  (s) => s.category === "plan_element",
);

export const STAKEHOLDER_ROLE_SLOTS = PLAN_CONCEPTS.filter(
  (s) => s.category === "stakeholder_role",
);
