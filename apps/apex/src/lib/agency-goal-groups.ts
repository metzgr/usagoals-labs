import type { Document, Goal, Measure } from "@/api/client";
import { buildGoalHierarchy, type GoalHierarchy } from "@/lib/goal-hierarchy";

export interface AgencyDocumentGoalGroup {
  docId: number | null;
  docTitle: string;
  fiscalYear?: string;
  hasFile: boolean;
  /** Flat all-goal collection used for hierarchy resolution. */
  goals: Goal[];
  /** Document-scoped indexes used to render only roots at the top level. */
  hierarchy: GoalHierarchy;
  /** User-facing Goal total; attached Goals render beneath these roots. */
  rootGoalCount: number;
}

export function countRootGoals(goals: Goal[]): number {
  return buildGoalHierarchy(goals).rootGoals.length;
}

export function collectAllMeasures(goals: Goal[]): Measure[] {
  const result: Measure[] = [];
  for (const goal of goals) {
    result.push(...(goal.measures ?? []));
    for (const objective of goal.objectives ?? []) {
      result.push(...(objective.measures ?? []));
    }
  }
  return result;
}

export function groupGoalsByDocument(
  goals: Goal[],
  documents: Document[]
): AgencyDocumentGoalGroup[] {
  const documentsById = new Map(documents.map((document) => [document.id, document]));
  const goalsByDocument = new Map<number | null, Goal[]>();

  for (const goal of goals) {
    const documentId = goal.document_id ?? null;
    const documentGoals = goalsByDocument.get(documentId) || [];
    documentGoals.push(goal);
    goalsByDocument.set(documentId, documentGoals);
  }

  const result: AgencyDocumentGoalGroup[] = [];
  for (const [docId, documentGoals] of goalsByDocument) {
    const document = docId == null ? undefined : documentsById.get(docId);
    const hierarchy = buildGoalHierarchy(documentGoals);
    result.push({
      docId,
      docTitle: document?.title ?? "Unlinked Goals",
      fiscalYear: document?.fiscal_year?.toString(),
      hasFile: Boolean(document?.file_path),
      goals: documentGoals,
      hierarchy,
      rootGoalCount: hierarchy.rootGoals.length,
    });
  }

  return result.sort((left, right) => {
    if (left.hasFile !== right.hasFile) return left.hasFile ? -1 : 1;
    return (right.fiscalYear ?? "").localeCompare(left.fiscalYear ?? "");
  });
}
