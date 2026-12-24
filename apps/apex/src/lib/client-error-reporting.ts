export const CLIENT_ERROR_REPORT_LIMIT = 20;

export type ClientErrorKind = "render" | "request";

export type ClientErrorSource =
  | "route.agencies.load"
  | "route.plans.load"
  | "route.press-releases.load"
  | "route.render";

export type ClientErrorCategory =
  | "client"
  | "network"
  | "rate_limited"
  | "render"
  | "server"
  | "timeout"
  | "unknown";

export interface ClientErrorReport {
  category: ClientErrorCategory;
  kind: ClientErrorKind;
  sequence: number;
  source: ClientErrorSource;
  status: number | null;
}

type FailureShape = {
  code?: unknown;
  response?: { status?: unknown };
};

const reports: ClientErrorReport[] = [];
let nextSequence = 1;

function failureStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const status = (error as FailureShape).response?.status;
  return typeof status === "number" && Number.isInteger(status) ? status : null;
}

function failureCode(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  const code = (error as FailureShape).code;
  return typeof code === "string" ? code : "";
}

function failureCategory(
  error: unknown,
  kind: ClientErrorKind
): ClientErrorCategory {
  if (kind === "render") return "render";

  const code = failureCode(error);
  if (code === "ECONNABORTED" || code === "ETIMEDOUT") return "timeout";
  if (
    code === "EAI_AGAIN" ||
    code === "ECONNRESET" ||
    code === "ERR_NETWORK"
  ) {
    return "network";
  }

  const status = failureStatus(error);
  if (status === 429) return "rate_limited";
  if (status !== null && status >= 500) return "server";
  if (status !== null && status >= 400) return "client";
  return "unknown";
}

/**
 * Record a bounded, memory-only client failure receipt.
 *
 * The receipt deliberately accepts only a compile-time source identifier and
 * derives an allowlisted category/status. Raw errors, messages, request URLs,
 * payloads, and credentials are never retained or dispatched.
 */
export function reportClientError(
  source: ClientErrorSource,
  error: unknown,
  kind: ClientErrorKind = "request"
): ClientErrorReport {
  const report: ClientErrorReport = Object.freeze({
    category: failureCategory(error, kind),
    kind,
    sequence: nextSequence,
    source,
    status: failureStatus(error),
  });
  nextSequence += 1;
  reports.push(report);
  if (reports.length > CLIENT_ERROR_REPORT_LIMIT) reports.shift();

  if (
    typeof window !== "undefined" &&
    typeof window.dispatchEvent === "function" &&
    typeof CustomEvent === "function"
  ) {
    window.dispatchEvent(
      new CustomEvent<ClientErrorReport>("apex:client-error", {
        detail: report,
      })
    );
  }

  return report;
}

export function readClientErrorReports(): readonly ClientErrorReport[] {
  return reports.slice();
}

export function clearClientErrorReports(): void {
  reports.length = 0;
  nextSequence = 1;
}
