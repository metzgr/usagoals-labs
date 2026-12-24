import { describe, expect, it, vi } from "vitest";

import {
  installVitePreloadErrorRecovery,
  shouldReloadAfterPreloadError,
  VITE_PRELOAD_ERROR_EVENT,
} from "./preload-error-recovery";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("Vite preload error recovery", () => {
  it("allows one reload per URL inside the recovery window", () => {
    const storage = memoryStorage();

    expect(
      shouldReloadAfterPreloadError(storage, "https://example.test/explore", 1_000)
    ).toBe(true);
    expect(
      shouldReloadAfterPreloadError(storage, "https://example.test/explore", 1_001)
    ).toBe(false);
    expect(
      shouldReloadAfterPreloadError(storage, "https://example.test/agencies", 1_002)
    ).toBe(true);
    expect(
      shouldReloadAfterPreloadError(storage, "https://example.test/agencies", 31_002)
    ).toBe(true);
  });

  it("does not attempt an unbounded reload when session storage is unavailable", () => {
    const storage = {
      getItem: () => {
        throw new Error("storage disabled");
      },
      setItem: () => undefined,
    };

    expect(
      shouldReloadAfterPreloadError(storage, "https://example.test/explore", 1_000)
    ).toBe(false);
  });

  it("prevents the first preload rejection, reloads, and unregisters cleanly", () => {
    const listeners = new Map<string, EventListener>();
    const reload = vi.fn();
    const target = {
      addEventListener: (type: string, listener: EventListener) => {
        listeners.set(type, listener);
      },
      removeEventListener: (type: string, listener: EventListener) => {
        if (listeners.get(type) === listener) listeners.delete(type);
      },
      location: {
        href: "https://example.test/explore",
        reload,
      },
      sessionStorage: memoryStorage(),
    };
    const dispose = installVitePreloadErrorRecovery(target, () => 1_000);
    const firstEvent = { preventDefault: vi.fn() } as unknown as Event;

    listeners.get(VITE_PRELOAD_ERROR_EVENT)?.(firstEvent);

    expect(firstEvent.preventDefault).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();

    const secondEvent = { preventDefault: vi.fn() } as unknown as Event;
    listeners.get(VITE_PRELOAD_ERROR_EVENT)?.(secondEvent);
    expect(secondEvent.preventDefault).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();

    dispose();
    expect(listeners.has(VITE_PRELOAD_ERROR_EVENT)).toBe(false);
  });
});
