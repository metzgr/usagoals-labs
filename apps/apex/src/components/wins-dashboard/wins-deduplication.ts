import type { PressReleaseWinItem } from "@/api/client";

function normalizedDisplayTitle(win: PressReleaseWinItem): string {
  const title = win.win_title?.trim() || win.press_release_title.trim();
  return title.normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

const CONFIDENCE_RANK: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function timestamp(value?: string | null): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

function isPreferredRepresentative(
  candidate: PressReleaseWinItem,
  current: PressReleaseWinItem
): boolean {
  const candidateHasCuratedTitle = Boolean(candidate.win_title?.trim());
  const currentHasCuratedTitle = Boolean(current.win_title?.trim());
  if (candidateHasCuratedTitle !== currentHasCuratedTitle) {
    return candidateHasCuratedTitle;
  }

  const candidateConfidence =
    CONFIDENCE_RANK[candidate.confidence?.toLowerCase() ?? ""] ?? 0;
  const currentConfidence =
    CONFIDENCE_RANK[current.confidence?.toLowerCase() ?? ""] ?? 0;
  if (candidateConfidence !== currentConfidence) {
    return candidateConfidence > currentConfidence;
  }

  const candidatePublished = timestamp(candidate.press_release_published_at);
  const currentPublished = timestamp(current.press_release_published_at);
  if (candidatePublished !== currentPublished) {
    return candidatePublished > currentPublished;
  }

  const candidateMatched = timestamp(candidate.matched_at);
  const currentMatched = timestamp(current.matched_at);
  if (candidateMatched !== currentMatched) {
    return candidateMatched > currentMatched;
  }

  return candidate.id > current.id;
}

/**
 * Collapse repeated alignment records into the objective-level win users see.
 * The same title remains visible when it belongs to a different objective.
 */
export function dedupeWinsWithinObjectives(
  wins: PressReleaseWinItem[]
): PressReleaseWinItem[] {
  const indexByObjective = new Map<number, Map<string, number>>();
  const deduped: PressReleaseWinItem[] = [];

  for (const win of wins) {
    let titleIndex = indexByObjective.get(win.objective_id);
    if (!titleIndex) {
      titleIndex = new Map<string, number>();
      indexByObjective.set(win.objective_id, titleIndex);
    }
    const title = normalizedDisplayTitle(win);
    const existingIndex = titleIndex.get(title);
    if (existingIndex === undefined) {
      titleIndex.set(title, deduped.length);
      deduped.push(win);
      continue;
    }
    if (isPreferredRepresentative(win, deduped[existingIndex])) {
      deduped[existingIndex] = win;
    }
  }

  return deduped;
}

/**
 * Collapse strategy-alignment copies for the flat list. A press release can
 * contain multiple distinct wins, so release identity and display title both
 * participate in the key.
 */
export function dedupeWinsForConsolidatedList(
  wins: PressReleaseWinItem[]
): PressReleaseWinItem[] {
  const indexByRelease = new Map<number, Map<string, number>>();
  const deduped: PressReleaseWinItem[] = [];

  for (const win of wins) {
    let titleIndex = indexByRelease.get(win.press_release_id);
    if (!titleIndex) {
      titleIndex = new Map<string, number>();
      indexByRelease.set(win.press_release_id, titleIndex);
    }
    const title = normalizedDisplayTitle(win);
    const existingIndex = titleIndex.get(title);
    if (existingIndex === undefined) {
      titleIndex.set(title, deduped.length);
      deduped.push(win);
      continue;
    }
    if (isPreferredRepresentative(win, deduped[existingIndex])) {
      deduped[existingIndex] = win;
    }
  }

  return deduped;
}
