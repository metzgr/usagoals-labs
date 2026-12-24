import { useCallback, useMemo, useRef } from "react";
import {
  type NavigateOptions,
  useLocation,
  useNavigate,
} from "react-router-dom";

export type SearchParamScalar = string | number | boolean;

/**
 * Nullish and empty-string values remove a parameter. Other scalar values are
 * serialized with their stable string representation.
 */
export type SearchParamPatch = Readonly<
  Record<string, SearchParamScalar | null | undefined>
>;

export interface UrlLocationSnapshot {
  pathname: string;
  search?: string;
  hash?: string;
}

export interface UrlSearchNavigationTarget {
  pathname: string;
  search: string;
  hash: string;
}

const URL_DETAIL_ENTRY_STATE_KEY = "__apexUrlDetailEntry";

interface UrlDetailEntryState {
  param: string;
  value: string;
}

function recordState(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Mark a pushed history entry as a detail opened from its current list. */
export function buildUrlDetailEntryState(
  currentState: unknown,
  param: string,
  value: string
): Record<string, unknown> {
  return {
    ...recordState(currentState),
    [URL_DETAIL_ENTRY_STATE_KEY]: { param, value },
  };
}

/** True when closing the detail should return to its preceding list entry. */
export function isUrlDetailEntryState(
  state: unknown,
  param: string,
  value: string
): boolean {
  const marker = recordState(state)[URL_DETAIL_ENTRY_STATE_KEY];
  if (marker === null || typeof marker !== "object" || Array.isArray(marker)) {
    return false;
  }
  const detail = marker as Partial<UrlDetailEntryState>;
  return detail.param === param && detail.value === value;
}

export function patchUrlSearchParams(
  current: URLSearchParams | string,
  patch: SearchParamPatch
): URLSearchParams {
  const next = new URLSearchParams(current);

  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined || value === "") {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
  }

  return next;
}

/** Read an arbitrary scalar without trimming or otherwise changing its value. */
export function parseSearchScalar(
  searchParams: URLSearchParams,
  key: string,
  defaultValue = ""
): string {
  return searchParams.get(key) ?? defaultValue;
}

/** Parse a finite URL value, falling back when the value is absent or invalid. */
export function parseStableSearchParam<T extends string>(
  searchParams: URLSearchParams,
  key: string,
  allowedValues: readonly T[],
  defaultValue: T
): T {
  const value = searchParams.get(key);
  return value !== null && allowedValues.includes(value as T)
    ? (value as T)
    : defaultValue;
}

/** Parse a finite optional URL value, returning null when it is absent or invalid. */
export function parseOptionalStableSearchParam<T extends string>(
  searchParams: URLSearchParams,
  key: string,
  allowedValues: readonly T[]
): T | null {
  const value = searchParams.get(key);
  return value !== null && allowedValues.includes(value as T)
    ? (value as T)
    : null;
}

/**
 * Build a React Router navigation target while retaining the current pathname,
 * hash, and any search parameters not named in the patch.
 */
export function buildUrlSearchNavigationTarget(
  location: UrlLocationSnapshot,
  patch: SearchParamPatch
): UrlSearchNavigationTarget {
  const nextParams = patchUrlSearchParams(location.search ?? "", patch);
  const encodedSearch = nextParams.toString();

  return {
    pathname: location.pathname,
    search: encodedSearch ? `?${encodedSearch}` : "",
    hash: location.hash ?? "",
  };
}

/**
 * A small URL-state primitive for controls that should be linkable and support
 * browser Back/Forward. Updates push by default; pass `{ replace: true }` for
 * transient changes such as search typing.
 */
export function useUrlSearchState(): {
  searchParams: URLSearchParams;
  updateSearchParams: (
    patch: SearchParamPatch,
    options?: NavigateOptions
  ) => void;
} {
  const location = useLocation();
  const navigate = useNavigate();
  const locationRef = useRef(location);
  locationRef.current = location;
  const searchParams = useMemo(
    () => new URLSearchParams(location.search),
    [location.search]
  );

  const updateSearchParams = useCallback(
    (patch: SearchParamPatch, options?: NavigateOptions) => {
      const currentLocation = locationRef.current;
      const target = buildUrlSearchNavigationTarget(currentLocation, patch);
      if (
        target.pathname === currentLocation.pathname &&
        target.search === currentLocation.search &&
        target.hash === currentLocation.hash
      ) {
        return;
      }
      navigate(target, options);
    },
    [navigate]
  );

  return { searchParams, updateSearchParams };
}
