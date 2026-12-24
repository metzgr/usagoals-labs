import { useCallback, useEffect, useRef, useState } from "react";

import {
  search,
  type SearchResponse,
  type SearchResult,
} from "@/api/client";
import {
  isRequestCancelled,
  LatestRequestController,
  userSafeRequestMessage,
} from "@/api/request-resilience";

const DEFAULT_LIMIT = 50;
const SEARCH_DELAY_MS = 250;

type CorpusSearchOptions = {
  documentId?: number;
  limit?: number;
};

export function useCorpusSearch(
  query: string,
  { documentId, limit = DEFAULT_LIMIT }: CorpusSearchOptions = {}
) {
  const normalizedQuery = query.trim().replace(/\s+/g, " ");
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestController = useRef<LatestRequestController | null>(null);
  const loadMoreController = useRef<LatestRequestController | null>(null);
  if (requestController.current === null) {
    requestController.current = new LatestRequestController();
  }
  if (loadMoreController.current === null) {
    loadMoreController.current = new LatestRequestController();
  }

  useEffect(() => {
    requestController.current!.cancel();
    loadMoreController.current!.cancel();

    if (normalizedQuery.length < 2) {
      setResponse(null);
      setResults([]);
      setLoading(false);
      setLoadingMore(false);
      setError(null);
      return;
    }

    const request = requestController.current!.start();
    setResponse(null);
    setResults([]);
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(() => {
      search(
        normalizedQuery,
        { document_id: documentId, limit, offset: 0 },
        request.signal
      )
        .then((data) => {
          if (!request.isCurrent()) return;
          setResponse(data);
          setResults(data.results);
        })
        .catch((requestError: unknown) => {
          if (
            !request.isCurrent() ||
            isRequestCancelled(requestError, request.signal)
          ) {
            return;
          }
          setResponse(null);
          setResults([]);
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
    }, SEARCH_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
      request.cancel();
      loadMoreController.current!.cancel();
    };
  }, [documentId, limit, normalizedQuery]);

  const loadMore = useCallback(async () => {
    if (
      normalizedQuery.length < 2 ||
      !response ||
      results.length >= response.total ||
      loadingMore
    ) {
      return;
    }
    const request = loadMoreController.current!.start();
    setLoadingMore(true);
    setError(null);
    try {
      const next = await search(
        normalizedQuery,
        { document_id: documentId, limit, offset: results.length },
        request.signal
      );
      if (!request.isCurrent()) return;
      setResponse(next);
      setResults((current) => [...current, ...next.results]);
    } catch (requestError: unknown) {
      if (
        request.isCurrent() &&
        !isRequestCancelled(requestError, request.signal)
      ) {
        setError(
          userSafeRequestMessage(
            requestError,
            "More excerpts could not be loaded. Please try again."
          )
        );
      }
    } finally {
      if (request.isCurrent()) {
        setLoadingMore(false);
        request.finish();
      }
    }
  }, [documentId, limit, loadingMore, normalizedQuery, response, results.length]);

  return {
    normalizedQuery,
    response,
    results,
    loading,
    loadingMore,
    error,
    loadMore,
    hasMore: Boolean(response && results.length < response.total),
    ready: normalizedQuery.length >= 2,
  };
}
