import { useCallback, useEffect, useRef, useState } from "react";

import {
  isRequestCancelled,
  LatestRequestController,
  userSafeRequestMessage,
} from "@/api/request-resilience";
import {
  reportClientError,
  type ClientErrorSource,
} from "@/lib/client-error-reporting";

interface RouteResourceOptions<T> {
  errorMessage: string;
  initialData: T;
  load: (signal: AbortSignal) => Promise<T>;
  source: ClientErrorSource;
}

export function useRouteResource<T>({
  errorMessage,
  initialData,
  load,
  source,
}: RouteResourceOptions<T>) {
  const [data, setData] = useState<T>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const requestController = useRef<LatestRequestController | null>(null);
  if (requestController.current === null) {
    requestController.current = new LatestRequestController();
  }

  useEffect(() => {
    const request = requestController.current!.start();
    setLoading(true);
    setError(null);

    load(request.signal)
      .then((nextData) => {
        if (request.isCurrent()) setData(nextData);
      })
      .catch((requestError: unknown) => {
        if (
          !request.isCurrent() ||
          isRequestCancelled(requestError, request.signal)
        ) {
          return;
        }
        reportClientError(source, requestError);
        setError(userSafeRequestMessage(requestError, errorMessage));
      })
      .finally(() => {
        if (!request.isCurrent()) return;
        setLoading(false);
        request.finish();
      });

    return () => request.cancel();
  }, [attempt, errorMessage, load, source]);

  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return { data, error, loading, retry };
}
