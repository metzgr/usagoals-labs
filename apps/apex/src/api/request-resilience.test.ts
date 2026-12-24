import type { AxiosInstance } from "axios";
import { describe, expect, it, vi } from "vitest";

import {
  API_RETRY_LIMIT,
  ApiRequestCancelledError,
  installApiResilience,
  isRequestCancelled,
  LatestRequestController,
  userSafeRequestMessage,
  waitForRetry,
} from "./request-resilience";

function fakeClient() {
  let fulfilled: ((response: unknown) => unknown) | undefined;
  let rejected: ((error: unknown) => Promise<unknown>) | undefined;
  const request = vi.fn().mockResolvedValue({ data: "retried" });
  const use = vi.fn(
    (
      nextFulfilled: (response: unknown) => unknown,
      nextRejected: (error: unknown) => Promise<unknown>
    ) => {
      fulfilled = nextFulfilled;
      rejected = nextRejected;
      return 7;
    }
  );
  const client = {
    request,
    interceptors: { response: { use } },
  } as unknown as AxiosInstance;
  return {
    client,
    request,
    use,
    fulfilled: () => fulfilled!,
    rejected: () => rejected!,
  };
}

function apiFailure({
  code,
  method = "get",
  signal,
  status,
  retryAfter,
}: {
  code?: string;
  method?: string;
  retryAfter?: string;
  signal?: AbortSignal;
  status?: number;
}) {
  return {
    code,
    config: { headers: {}, method, signal },
    response:
      status === undefined
        ? undefined
        : { status, headers: retryAfter ? { "retry-after": retryAfter } : {} },
  };
}

describe("API retry policy", () => {
  it("passes successful responses through without transforming payloads", () => {
    const fake = fakeClient();
    expect(installApiResilience(fake.client)).toBe(7);
    const response = { data: { tags: "source-shaped" } };

    expect(fake.fulfilled()(response)).toBe(response);
  });

  it("retries one transient GET and preserves the original request config", async () => {
    const fake = fakeClient();
    const delay = vi.fn().mockResolvedValue(undefined);
    installApiResilience(fake.client, { delay });
    const failure = apiFailure({ status: 503 });

    await expect(fake.rejected()(failure)).resolves.toEqual({ data: "retried" });

    expect(delay).toHaveBeenCalledWith(250, undefined);
    expect(fake.request).toHaveBeenCalledWith(failure.config);
    expect(
      (failure.config as unknown as Record<string, unknown>).__apexRetryCount
    ).toBe(API_RETRY_LIMIT);
    await expect(fake.rejected()(failure)).rejects.toBe(failure);
    expect(fake.request).toHaveBeenCalledTimes(1);
  });

  it("caps Retry-After and never retries a mutation", async () => {
    const fake = fakeClient();
    const delay = vi.fn().mockResolvedValue(undefined);
    installApiResilience(fake.client, { delay });
    const throttled = apiFailure({ status: 429, retryAfter: "120" });
    const mutation = apiFailure({ method: "post", status: 503 });

    await fake.rejected()(throttled);
    await expect(fake.rejected()(mutation)).rejects.toBe(mutation);

    expect(delay).toHaveBeenCalledWith(2_000, undefined);
    expect(fake.request).toHaveBeenCalledTimes(1);
  });

  it("signals an expired session only for unauthorized protected requests", async () => {
    const fake = fakeClient();
    const onUnauthorized = vi.fn();
    installApiResilience(fake.client, { onUnauthorized });
    for (const url of ["/auth/me", "/auth/code", "/auth/verify", "/search/catalog"]) {
      const failure = apiFailure({ status: 401 });
      Object.assign(failure.config, { url });
      await expect(fake.rejected()(failure)).rejects.toBe(failure);
    }
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(fake.request).not.toHaveBeenCalled();
  });

  it("does not retry an aborted request or a non-transient response", async () => {
    const fake = fakeClient();
    const delay = vi.fn().mockResolvedValue(undefined);
    installApiResilience(fake.client, { delay });
    const controller = new AbortController();
    controller.abort();
    const aborted = apiFailure({
      code: "ERR_NETWORK",
      signal: controller.signal,
    });
    const notFound = apiFailure({ status: 404 });

    await expect(fake.rejected()(aborted)).rejects.toBe(aborted);
    await expect(fake.rejected()(notFound)).rejects.toBe(notFound);
    expect(delay).not.toHaveBeenCalled();
    expect(fake.request).not.toHaveBeenCalled();
  });
});

describe("request cancellation and stale-result guards", () => {
  it("aborts a superseded ticket and cannot cancel its replacement", () => {
    const requests = new LatestRequestController();
    const first = requests.start();
    const second = requests.start();

    expect(first.signal.aborted).toBe(true);
    expect(first.isCurrent()).toBe(false);
    expect(second.signal.aborted).toBe(false);
    expect(second.isCurrent()).toBe(true);

    first.cancel();
    expect(second.isCurrent()).toBe(true);
    second.finish();
    expect(second.isCurrent()).toBe(false);
  });

  it("interrupts retry backoff immediately when the caller aborts", async () => {
    const controller = new AbortController();
    const waiting = waitForRetry(60_000, controller.signal);

    controller.abort();

    const cancellation = await waiting.catch((error) => error);
    expect(cancellation).toBeInstanceOf(ApiRequestCancelledError);
    expect(isRequestCancelled(cancellation)).toBe(true);
  });

  it("recognizes common cancellation forms without classifying timeouts as aborts", () => {
    expect(isRequestCancelled({ code: "ERR_CANCELED" })).toBe(true);
    expect(isRequestCancelled({ name: "AbortError" })).toBe(true);
    expect(isRequestCancelled({ code: "ECONNABORTED" })).toBe(false);
  });

  it("returns allowlisted messages without exposing server details", () => {
    const secret = "database-password=hunter2";
    const message = userSafeRequestMessage({
      message: secret,
      response: { status: 503, data: secret },
    });

    expect(message).toBe("The service is temporarily unavailable. Please try again.");
    expect(message).not.toContain(secret);
  });
});
