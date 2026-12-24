import {
  parseSearchScalar,
  parseStableSearchParam,
} from "@/lib/url-search-state";

export const PRESS_RELEASE_SORT_KEYS = [
  "matches",
  "published_at",
  "title",
] as const;
export type PressReleaseSortKey = (typeof PRESS_RELEASE_SORT_KEYS)[number];

export const PRESS_RELEASE_SORT_DIRECTIONS = ["asc", "desc"] as const;
export type PressReleaseSortDirection =
  (typeof PRESS_RELEASE_SORT_DIRECTIONS)[number];

export interface PressReleaseReviewUrlState {
  query: string;
  matchQuery: string;
  showMatchesOnly: boolean;
  sortKey: PressReleaseSortKey;
  sortDirection: PressReleaseSortDirection;
  /** The raw detail value distinguishes an absent default from a stale link. */
  detail: string | null;
  detailId: number | null;
}

export function pressReleaseDetailParam(id: number): string {
  return `press-release:${id}`;
}

export function parsePressReleaseDetailId(value: string | null): number | null {
  if (!value) return null;
  const match = /^press-release:([1-9]\d*)$/.exec(value);
  if (!match) return null;

  const id = Number(match[1]);
  return Number.isSafeInteger(id) ? id : null;
}

export function pressReleaseReviewUrlState(
  searchParams: URLSearchParams
): PressReleaseReviewUrlState {
  const sortKey = parseStableSearchParam(
    searchParams,
    "sort",
    PRESS_RELEASE_SORT_KEYS,
    "matches"
  );
  const defaultDirection: PressReleaseSortDirection =
    sortKey === "title" ? "asc" : "desc";
  const detail = searchParams.get("detail");

  return {
    query: parseSearchScalar(searchParams, "q"),
    matchQuery: parseSearchScalar(searchParams, "match_q"),
    showMatchesOnly: searchParams.get("matched") === "1",
    sortKey,
    sortDirection: parseStableSearchParam(
      searchParams,
      "dir",
      PRESS_RELEASE_SORT_DIRECTIONS,
      defaultDirection
    ),
    detail,
    detailId: parsePressReleaseDetailId(detail),
  };
}

export function defaultPressReleaseSortDirection(
  sortKey: PressReleaseSortKey
): PressReleaseSortDirection {
  return sortKey === "title" ? "asc" : "desc";
}
