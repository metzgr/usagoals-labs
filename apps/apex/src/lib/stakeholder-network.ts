import type { PlanElementStakeholderRelation } from "@/api/client";
import type { NormalizedMeasure } from "./measure-analytics";
import { directRelationsForObjective, relationKey, relationName } from "./stakeholder-relations";

/**
 * A measure's nearest organizations, walking up its hierarchy. Measures
 * owned by an attached Goal inherit only the explicit lead organization(s)
 * on that Goal's resolved parent element. If that parent cannot be resolved,
 * fail closed instead of falling through to a broader objective roster.
 */
export function nearestStakeholderRelations(
  entry: NormalizedMeasure
): PlanElementStakeholderRelation[] {
  const elementRelations = entry.element?.stakeholder_relations;
  if (elementRelations && elementRelations.length > 0) return elementRelations;

  if (entry.goal?.parent_plan_element_id != null) {
    const directGoalRelations = entry.goal.stakeholder_relations;
    if (directGoalRelations && directGoalRelations.length > 0) {
      return directGoalRelations;
    }

    const parent = entry.ownershipParentElement;
    if (!parent || parent.id !== entry.goal.parent_plan_element_id) return [];
    return (parent.stakeholder_relations || []).filter(
      (relation) => relation.role?.trim().toLowerCase() === "lead"
    );
  }

  const levels = [
    entry.objective ? directRelationsForObjective(entry.objective) : undefined,
    entry.goal?.stakeholder_relations,
  ];
  for (const relations of levels) {
    if (relations && relations.length > 0) return relations;
  }
  return [];
}

export function nearestStakeholderKeys(entry: NormalizedMeasure): Set<string> {
  const keys = new Set<string>();
  for (const relation of nearestStakeholderRelations(entry)) {
    const key = relationKey(relation);
    if (key) keys.add(key);
  }
  return keys;
}

export interface StakeholderNode {
  key: string;
  /** Short display label (abbreviation-preferring, same as the org filter). */
  label: string;
  fullName?: string;
  /** Measures whose nearest stakeholder neighborhood names this org. */
  measureCount: number;
  /** Goal contributing most of those measures; null for plan-wide orgs. */
  primaryGoalId: number | null;
}

export interface StakeholderLink {
  /** Node keys, a < b lexically so each pair appears once. */
  a: string;
  b: string;
  /** Shared-measure co-occurrence: how many measures name both orgs. */
  weight: number;
  sharedMeasureIds: number[];
}

export interface StakeholderNetwork {
  /** Already in baseline display order (goal clusters, hubs first). */
  nodes: StakeholderNode[];
  links: StakeholderLink[];
  /** Org count before the maxNodes cap (for "Top N of M" disclosure). */
  totalOrgs: number;
  measuresWithStakeholders: number;
  /** 1 normally; 2 when weak links were pruned for legibility. */
  minWeightShown: number;
}

/**
 * The ownership view remains useful when organizations own separate measures:
 * nodes encode each organization's measure footprint even when there are no
 * co-ownership links to draw. A single organization is represented by the
 * Organizations stat instead of a one-node chart.
 */
export function hasOwnershipChart(network: StakeholderNetwork): boolean {
  return network.nodes.length >= 2;
}

interface OrgAccumulator {
  key: string;
  label: string;
  fullName?: string;
  measureCount: number;
  goalCounts: Map<number | null, number>;
}

const DEFAULT_MAX_NODES = 15;
const MAX_LINKS_BEFORE_PRUNE = 100;

/**
 * Build the plan's stakeholder co-involvement network. Two orgs are linked
 * when they appear together in the same measure's nearest stakeholder
 * neighborhood — i.e. they are jointly on the hook for that measure — and
 * the link weight is the count of such shared measures.
 */
export function buildStakeholderNetwork(
  measures: NormalizedMeasure[],
  options?: { maxNodes?: number }
): StakeholderNetwork {
  const maxNodes = options?.maxNodes ?? DEFAULT_MAX_NODES;
  const orgs = new Map<string, OrgAccumulator>();
  const linkMap = new Map<string, { a: string; b: string; weight: number; sharedMeasureIds: number[] }>();
  // Goals in plan traversal order (collectPlanMeasures walks the plan in
  // document order), used to order goal clusters along the baseline.
  const goalOrder = new Map<number | null, number>();
  let measuresWithStakeholders = 0;

  for (const entry of measures) {
    const relations = nearestStakeholderRelations(entry);
    if (relations.length === 0) continue;

    const goalId = entry.goal?.id ?? null;
    if (!goalOrder.has(goalId)) goalOrder.set(goalId, goalOrder.size);

    const keys: string[] = [];
    for (const relation of relations) {
      const key = relationKey(relation);
      if (!key || keys.includes(key)) continue;
      keys.push(key);
      let org = orgs.get(key);
      if (!org) {
        org = {
          key,
          label: relationName(relation),
          fullName: relation.stakeholder?.name,
          measureCount: 0,
          goalCounts: new Map(),
        };
        orgs.set(key, org);
      }
      org.measureCount += 1;
      org.goalCounts.set(goalId, (org.goalCounts.get(goalId) || 0) + 1);
    }
    if (keys.length === 0) continue;
    measuresWithStakeholders += 1;

    keys.sort();
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length; j += 1) {
        const pairKey = `${keys[i]}|${keys[j]}`;
        let link = linkMap.get(pairKey);
        if (!link) {
          link = { a: keys[i], b: keys[j], weight: 0, sharedMeasureIds: [] };
          linkMap.set(pairKey, link);
        }
        link.weight += 1;
        link.sharedMeasureIds.push(entry.measure.id);
      }
    }
  }

  const totalOrgs = orgs.size;

  const clusterOrder = (goalId: number | null) =>
    goalId === null ? Number.MAX_SAFE_INTEGER : goalOrder.get(goalId) ?? Number.MAX_SAFE_INTEGER;

  const primaryGoalOf = (org: OrgAccumulator): number | null => {
    let best: number | null = null;
    let bestCount = 0;
    let bestOrder = Number.MAX_SAFE_INTEGER;
    for (const [goalId, count] of org.goalCounts) {
      const order = clusterOrder(goalId);
      if (count > bestCount || (count === bestCount && order < bestOrder)) {
        best = goalId;
        bestCount = count;
        bestOrder = order;
      }
    }
    return best;
  };

  let kept = [...orgs.values()];
  if (kept.length > maxNodes) {
    kept = kept
      .sort((a, b) => b.measureCount - a.measureCount || (a.key < b.key ? -1 : 1))
      .slice(0, maxNodes);
  }
  const keptKeys = new Set(kept.map((org) => org.key));

  // Baseline order: goal clusters in plan order (goal-less last), hubs first
  // within a cluster. Co-occurrence happens within a measure — which lives
  // under one goal — so clustering by primary goal collapses most long arcs.
  const nodes: StakeholderNode[] = kept
    .map((org) => ({
      key: org.key,
      label: org.label,
      fullName: org.fullName,
      measureCount: org.measureCount,
      primaryGoalId: primaryGoalOf(org),
    }))
    .sort(
      (a, b) =>
        clusterOrder(a.primaryGoalId) - clusterOrder(b.primaryGoalId) ||
        b.measureCount - a.measureCount ||
        (a.key < b.key ? -1 : 1)
    );

  let links = [...linkMap.values()].filter((link) => keptKeys.has(link.a) && keptKeys.has(link.b));
  let minWeightShown = 1;
  if (links.length > MAX_LINKS_BEFORE_PRUNE) {
    minWeightShown = 2;
    links = links.filter((link) => link.weight >= 2);
  }
  links.sort((a, b) => a.weight - b.weight); // draw heavy arcs last (on top)

  return { nodes, links, totalOrgs, measuresWithStakeholders, minWeightShown };
}
