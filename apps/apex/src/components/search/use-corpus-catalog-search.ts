import { useEffect, useRef, useState } from "react";

import {
  searchCatalog,
  type SearchCatalogGroup,
  type SearchCatalogGroupType,
  type SearchCatalogResponse,
} from "@/api/client";
import {
  isRequestCancelled,
  LatestRequestController,
  userSafeRequestMessage,
} from "@/api/request-resilience";
import type { A11Part6Term } from "@/lib/a11-goal-terms";

const DEFAULT_GROUP_LIMIT = 30;
const DEFAULT_EXCERPT_LIMIT = 10;
const SEARCH_DELAY_MS = 250;

export interface CorpusCatalogFilters {
  a11Term?: A11Part6Term;
  agencyId?: number;
  groupKind?: SearchCatalogGroupType;
}

export function orderCorpusCatalogGroups(
  groups: SearchCatalogGroup[],
  filters: CorpusCatalogFilters
): SearchCatalogGroup[] {
  if (filters.agencyId === undefined || filters.groupKind !== undefined) {
    return groups;
  }
  return [
    ...groups.filter((group) => group.kind === "plan"),
    ...groups.filter((group) => group.kind !== "plan"),
  ];
}

export function buildCorpusCatalogRequestFilters(
  filters: CorpusCatalogFilters,
  page: number
) {
  return {
    a11_term: filters.a11Term,
    agency_id: filters.agencyId,
    group_kind: filters.groupKind,
    order: "balanced" as const,
    group_limit: DEFAULT_GROUP_LIMIT,
    group_offset: page * DEFAULT_GROUP_LIMIT,
    excerpt_limit: DEFAULT_EXCERPT_LIMIT,
  };
}

export function useCorpusCatalogSearch(
  query: string,
  filters: CorpusCatalogFilters = {},
  page = 0
) {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  const searching = normalizedQuery.length >= 2;
  const [response, setResponse] = useState<SearchCatalogResponse | null>(null);
  const [groups, setGroups] = useState<SearchCatalogGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestController = useRef<LatestRequestController | null>(null);
  if (requestController.current === null) {
    requestController.current = new LatestRequestController();
  }

  useEffect(() => {
    const request = requestController.current!.start();
    setResponse(null);
    setGroups([]);
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      searchCatalog(
        searching ? normalizedQuery : undefined,
        buildCorpusCatalogRequestFilters(filters, page),
        request.signal
      )
        .then((data) => {
          if (!request.isCurrent()) return;
          setResponse(data);
          setGroups(orderCorpusCatalogGroups(data.groups, filters));
        })
        .catch((requestError: unknown) => {
          if (
            !request.isCurrent() ||
            isRequestCancelled(requestError, request.signal)
          ) {
            return;
          }
          setError(
            userSafeRequestMessage(
              requestError,
              "Search could not be completed. Please try again."
            )
          );
        })
        .finally(() => {
          if (!request.isCurrent()) return;
          setLoading(false);
          request.finish();
        });
    }, searching ? SEARCH_DELAY_MS : 0);

    return () => {
      window.clearTimeout(timer);
      request.cancel();
    };
  }, [
    filters.a11Term,
    filters.agencyId,
    filters.groupKind,
    normalizedQuery,
    page,
    searching,
  ]);

  return {
    normalizedQuery,
    response,
    groups,
    loading,
    error,
    pageSize: DEFAULT_GROUP_LIMIT,
    ready: Boolean(response || loading || error),
    searching,
  };
}
