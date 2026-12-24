import { afterEach, describe, expect, it } from "vitest";

import {
  clearClientErrorReports,
  CLIENT_ERROR_REPORT_LIMIT,
  readClientErrorReports,
  reportClientError,
} from "./client-error-reporting";

afterEach(() => clearClientErrorReports());

describe("local client error receipts", () => {
  it("records only allowlisted metadata and never retains the raw failure", () => {
    const failure = {
      code: "ERR_NETWORK",
      config: {
        headers: { Authorization: "Bearer private-token" },
        url: "/api/documents?secret=private-token",
      },
      message: "USAI_API_KEY=private-token",
      request: { body: "sensitive document text" },
    };

    reportClientError("route.agencies.load", failure);

    expect(readClientErrorReports()).toEqual([
      {
        category: "network",
        kind: "request",
        sequence: 1,
        source: "route.agencies.load",
        status: null,
      },
    ]);
    const serialized = JSON.stringify(readClientErrorReports());
    expect(serialized).not.toContain("private-token");
    expect(serialized).not.toContain("sensitive document text");
    expect(serialized).not.toContain("/api/documents");
  });

  it("classifies safe operational signals and caps the in-memory journal", () => {
    reportClientError("route.plans.load", { response: { status: 429 } });
    reportClientError("route.press-releases.load", { code: "ETIMEDOUT" });
    reportClientError("route.render", new Error("hidden"), "render");

    for (let index = 0; index < CLIENT_ERROR_REPORT_LIMIT; index += 1) {
      reportClientError("route.agencies.load", {
        response: { status: 503 },
      });
    }

    const receipts = readClientErrorReports();
    expect(receipts).toHaveLength(CLIENT_ERROR_REPORT_LIMIT);
    expect(receipts[0].sequence).toBe(4);
    expect(receipts[receipts.length - 1]).toMatchObject({
      category: "server",
      sequence: CLIENT_ERROR_REPORT_LIMIT + 3,
      status: 503,
    });
  });
});
