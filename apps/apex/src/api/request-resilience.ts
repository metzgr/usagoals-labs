import type {
  AxiosInstance,
  AxiosResponse,
  GenericAbortSignal,
  InternalAxiosRequestConfig,
} from "axios";

export const API_TIMEOUT_MS = 15_000;
export const API_RETRY_LIMIT = 1;
export const API_RETRY_BASE_DELAY_MS = 250;
export const API_RETRY_MAX_DELAY_MS = 2_000;

const RETRYABLE_METHODS = new Set(["get", "head"]);
const RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 502, 503, 504]);
const RETRYABLE_NETWORK_CODES = new Set([
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNRESET",
  "ERR_NETWORK",
  "ETIMEDOUT",
]);
const RETRY_COUNT_KEY = "__apexRetryCount";

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  [RETRY_COUNT_KEY]?: number;
};

type ApiFailure = {
  code?: string;
  config?: RetryableRequestConfig;
  name?: string;
  response?: {
    headers?: unknown;
    status?: number;
  };
};

type RequestAbortSignal = AbortSignal | GenericAbortSignal;

export class ApiRequestCancelledError extends Error {
  readonly code = "ERR_CANCELED";

  constructor() {
    super("Request canceled");
    this.name = "AbortError";
  }
}

export function isRequestCancelled(
  error: unknown,
  signal?: RequestAbortSignal
): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== "object") return false;
  const candidate = error as Pick<ApiFailure, "code" | "name">;
  return (
    candidate.code === "ERR_CANCELED" ||
    candidate.name === "AbortError" ||
    candidate.name === "CanceledError"
  );
}

export interface LatestRequestTicket {
  readonly signal: AbortSignal;
  cancel(): void;
  finish(): void;
  isCurrent(): boolean;
}

/** Owns one latest-only request and rejects results from superseded work. */
export class LatestRequestController {
  private activeController: AbortController | null = null;

  start(): LatestRequestTicket {
    this.cancel();
    const controller = new AbortController();
    this.activeController = controller;

    const isCurrent = () =>
      this.activeController === controller && !controller.signal.aborted;

    return {
      signal: controller.signal,
      isCurrent,
      cancel: () => {
        if (this.activeController === controller) {
          this.activeController = null;
        }
        controller.abort();
      },
      finish: () => {
        if (this.activeController === controller) {
          this.activeController = null;
        }
      },
    };
  }

  cancel(): void {
    const controller = this.activeController;
    this.activeController = null;
    controller?.abort();
  }
}

export function userSafeRequestMessage(
  error: unknown,
  fallback = "The request could not be completed. Please try again."
): string {
  if (!error || typeof error !== "object") return fallback;
  const failure = error as ApiFailure;
  if (failure.code === "ECONNABORTED" || failure.code === "ETIMEDOUT") {
    return "The request took too long. Please try again.";
  }
  if (failure.response?.status === 429) {
    return "The service is receiving too many requests. Please try again shortly.";
  }
  if ((failure.response?.status ?? 0) >= 500) {
    return "The service is temporarily unavailable. Please try again.";
  }
  return fallback;
}

function headerValue(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== "object") return undefined;
  const withGetter = headers as { get?: (headerName: string) => unknown };
  const fromGetter = withGetter.get?.(name);
  if (typeof fromGetter === "string") return fromGetter;
  const record = headers as Record<string, unknown>;
  const direct = record[name] ?? record[name.toLowerCase()];
  return typeof direct === "string" || typeof direct === "number"
    ? String(direct)
    : undefined;
}

function retryDelayMs(
  failure: ApiFailure,
  retryNumber: number,
  baseDelayMs: number,
  maxDelayMs: number
): number {
  const retryAfter = headerValue(failure.response?.headers, "retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1_000, maxDelayMs);
    }
  }
  return Math.min(baseDelayMs * 2 ** Math.max(0, retryNumber - 1), maxDelayMs);
}

export function waitForRetry(
  delayMs: number,
  signal?: RequestAbortSignal
): Promise<void> {
  if (signal?.aborted) return Promise.reject(new ApiRequestCancelledError());

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiRequestCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.("abort", onAbort);
      resolve();
    }, Math.max(0, delayMs));
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });
}

function canRetry(failure: ApiFailure, retryLimit: number): boolean {
  const config = failure.config;
  if (!config || isRequestCancelled(failure, config.signal)) return false;
  if (!RETRYABLE_METHODS.has(String(config.method ?? "").toLowerCase())) {
    return false;
  }
  if ((config[RETRY_COUNT_KEY] ?? 0) >= retryLimit) return false;
  const status = failure.response?.status;
  if (typeof status === "number") return RETRYABLE_STATUS_CODES.has(status);
  return RETRYABLE_NETWORK_CODES.has(String(failure.code ?? ""));
}

type ApiResilienceOptions = {
  baseDelayMs?: number;
  delay?: typeof waitForRetry;
  onUnauthorized?: () => void;
};

/** Install one bounded retry layer; response payloads are never transformed. */
export function installApiResilience(
  client: AxiosInstance,
  {
    baseDelayMs = API_RETRY_BASE_DELAY_MS,
    delay = waitForRetry,
    onUnauthorized,
  }: ApiResilienceOptions = {}
): number {
  return client.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error: unknown) => {
      const failure = error as ApiFailure;
      // Sign-in and session probes handle their own unauthenticated responses.
      if (failure.response?.status === 401 && !failure.config?.url?.startsWith("/auth/")) {
        onUnauthorized?.();
      }
      if (!canRetry(failure, API_RETRY_LIMIT)) throw error;

      const config = failure.config!;
      const retryNumber = (config[RETRY_COUNT_KEY] ?? 0) + 1;
      config[RETRY_COUNT_KEY] = retryNumber;
      await delay(
        retryDelayMs(
          failure,
          retryNumber,
          Math.max(0, baseDelayMs),
          API_RETRY_MAX_DELAY_MS
        ),
        config.signal
      );
      if (config.signal?.aborted) throw new ApiRequestCancelledError();
      return client.request(config);
    }
  );
}
