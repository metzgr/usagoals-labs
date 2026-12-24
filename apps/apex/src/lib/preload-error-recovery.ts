export const VITE_PRELOAD_ERROR_EVENT = "vite:preloadError";

const PRELOAD_RECOVERY_STORAGE_KEY = "apex:preload-error-recovery";
const PRELOAD_RECOVERY_WINDOW_MS = 30_000;

type RecoveryStorage = Pick<Storage, "getItem" | "setItem">;

type PreloadErrorTarget = {
  addEventListener: (type: string, listener: EventListener) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
  location: Pick<Location, "href" | "reload">;
  sessionStorage: RecoveryStorage;
};

interface PreloadRecoveryMarker {
  href: string;
  recordedAt: number;
}

function parseMarker(raw: string | null): PreloadRecoveryMarker | null {
  if (!raw) return null;
  try {
    const marker = JSON.parse(raw) as Partial<PreloadRecoveryMarker>;
    return typeof marker.href === "string" &&
      typeof marker.recordedAt === "number" &&
      Number.isFinite(marker.recordedAt)
      ? { href: marker.href, recordedAt: marker.recordedAt }
      : null;
  } catch {
    return null;
  }
}

export function shouldReloadAfterPreloadError(
  storage: RecoveryStorage,
  href: string,
  now: number
): boolean {
  try {
    const marker = parseMarker(storage.getItem(PRELOAD_RECOVERY_STORAGE_KEY));
    if (
      marker?.href === href &&
      now - marker.recordedAt >= 0 &&
      now - marker.recordedAt < PRELOAD_RECOVERY_WINDOW_MS
    ) {
      return false;
    }
    storage.setItem(
      PRELOAD_RECOVERY_STORAGE_KEY,
      JSON.stringify({ href, recordedAt: now } satisfies PreloadRecoveryMarker)
    );
    return true;
  } catch {
    // Storage can be unavailable in hardened/private browsing contexts. Let
    // React's existing route boundary handle the error instead of risking a
    // reload loop that cannot be bounded.
    return false;
  }
}

/**
 * Recover once when a deployed Vite shell references a route chunk that no
 * longer exists. Vite emits this event before rejecting the lazy import; a
 * hard refresh retrieves the current HTML/chunk graph. The session marker
 * prevents repeated reloads for a persistent network or server failure.
 */
export function installVitePreloadErrorRecovery(
  target: PreloadErrorTarget = window as unknown as PreloadErrorTarget,
  now: () => number = Date.now
): () => void {
  const handlePreloadError: EventListener = (event) => {
    if (
      !shouldReloadAfterPreloadError(
        target.sessionStorage,
        target.location.href,
        now()
      )
    ) {
      return;
    }
    event.preventDefault();
    target.location.reload();
  };

  target.addEventListener(VITE_PRELOAD_ERROR_EVENT, handlePreloadError);
  return () =>
    target.removeEventListener(VITE_PRELOAD_ERROR_EVENT, handlePreloadError);
}
