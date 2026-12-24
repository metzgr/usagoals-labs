import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMocks = vi.hoisted(() => {
  const deleteRequest = vi.fn();
  const get = vi.fn();
  const post = vi.fn();
  const request = vi.fn();
  const useResponseInterceptor = vi.fn();
  const instance = {
    delete: deleteRequest,
    get,
    post,
    request,
    interceptors: { response: { use: useResponseInterceptor } },
  };
  return {
    create: vi.fn(() => instance),
    delete: deleteRequest,
    get,
    post,
    request,
    useResponseInterceptor,
  };
});

vi.mock("axios", () => ({
  default: {
    create: axiosMocks.create,
  },
}));

import {
  documentConnectionsCsvUrl,
  documentPdfUrl,
  getAgencies,
  getEvaluationReview,
  getConnection,
  getDocumentConnections,
  getGoals,
  getOpenApiSchema,
  getPlanSummary,
  getPlanElement,
  getPressReleaseSources,
  getThemeDetail,
  getThemes,
  requestSignInCode,
  signInWithDummyAccount,
  signInWithPassword,
  searchCatalog,
  searchGroupExcerpts,
  verifySignInCode,
} from "@/api/client";
import { API_TIMEOUT_MS } from "@/api/request-resilience";

describe("typed response boundaries", () => {
  beforeEach(() => {
    axiosMocks.get.mockReset();
  });

  it("uses the central timeout and does not mutate successful responses", () => {
    expect(axiosMocks.create).toHaveBeenCalledWith({
      baseURL: "/api",
      timeout: API_TIMEOUT_MS,
      withCredentials: true,
    });
    expect(axiosMocks.useResponseInterceptor).toHaveBeenCalledOnce();
    const fulfilled = axiosMocks.useResponseInterceptor.mock.calls[0][0];
    const response = { data: { tags: "source-shaped" } };
    expect(fulfilled(response)).toBe(response);
  });

  it("loads the API schema through the timeout/retry client", async () => {
    const controller = new AbortController();
    axiosMocks.get.mockResolvedValueOnce({ data: { openapi: "3.1.0" } });

    const schema = await getOpenApiSchema<{ openapi: string }>(
      controller.signal
    );

    expect(schema).toEqual({ openapi: "3.1.0" });
    expect(axiosMocks.get).toHaveBeenCalledWith("/openapi.json", {
      signal: controller.signal,
    });
  });

  it("keeps account credentials in POST bodies and sends no credentials for the local demo", async () => {
    const email = "alex@agency.gov";
    const password = " sample password ";
    await signInWithPassword(email, password, true);
    await signInWithDummyAccount();
    await requestSignInCode(email, true);
    await requestSignInCode(email, false);
    await verifySignInCode(email, "001234", password);
    expect(axiosMocks.post.mock.calls).toEqual([
      ["/auth/password", { email, password, remember: true }],
      ["/auth/demo", {}],
      ["/auth/code", { email, create: true }],
      ["/auth/code", { email, create: false }],
      ["/auth/verify", { email, token: "001234", password }],
    ]);
  });

  it("propagates cancellation through simple route collection requests", async () => {
    const controller = new AbortController();
    axiosMocks.get
      .mockResolvedValueOnce({ data: { data: [] } })
      .mockResolvedValueOnce({ data: { agencies: [] } })
      .mockResolvedValueOnce({ data: [] });

    await getAgencies(controller.signal);
    await getPlanSummary(controller.signal);
    await getPressReleaseSources(controller.signal);

    expect(axiosMocks.get).toHaveBeenNthCalledWith(1, "/agencies", {
      params: { limit: 200 },
      signal: controller.signal,
    });
    expect(axiosMocks.get).toHaveBeenNthCalledWith(2, "/plans/summary", {
      signal: controller.signal,
    });
    expect(axiosMocks.get).toHaveBeenNthCalledWith(
      3,
      "/press-releases/sources",
      { signal: controller.signal }
    );
  });

  it("normalizes goal and nested element tags only when loading goals", async () => {
    axiosMocks.get.mockResolvedValue({
      data: {
        data: [
          {
            id: 1,
            title: "Goal",
            tags: "equity, delivery",
            objectives: [
              {
                id: 2,
                title: "Objective",
                measures: [],
                plan_elements: [
                  {
                    id: 3,
                    document_id: 4,
                    element_type: "callout",
                    tags: "human_impact, case_study",
                  },
                ],
              },
            ],
          },
        ],
      },
    });

    const goals = await getGoals();

    expect(goals[0].tags).toEqual(["equity", "delivery"]);
    expect(goals[0].objectives[0].plan_elements?.[0].tags).toEqual([
      "human_impact",
      "case_study",
    ]);
  });

  it("normalizes review and plan-element payloads at their endpoints", async () => {
    axiosMocks.get
      .mockResolvedValueOnce({
        data: {
          document: { id: 4, file_path: "plan.pdf" },
          llm_goals: [{ id: 1, title: "Goal", tags: "delivery", objectives: [] }],
          document_elements: [
            {
              id: 3,
              document_id: 4,
              element_type: "callout",
              tags: "human_impact",
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 3,
          document_id: 4,
          element_type: "callout",
          tags: "case_study",
        },
      });

    const review = await getEvaluationReview(4);
    const element = await getPlanElement(3);

    expect(review.llm_goals[0].tags).toEqual(["delivery"]);
    expect(review.document_elements?.[0].tags).toEqual(["human_impact"]);
    expect(element.tags).toEqual(["case_study"]);
  });
});

describe("catalog API client", () => {
  beforeEach(() => {
    axiosMocks.get.mockReset();
    axiosMocks.get.mockResolvedValue({ data: {} });
  });

  it("sends the active A-11 term with paginated catalog filters", async () => {
    await searchCatalog("readiness", {
      a11_term: "agency_priority_goal",
      group_limit: 30,
      group_offset: 60,
    });

    expect(axiosMocks.get).toHaveBeenCalledWith("/search/catalog", {
      params: {
        q: "readiness",
        a11_term: "agency_priority_goal",
        group_limit: 30,
        group_offset: 60,
      },
      signal: undefined,
    });
  });

  it("sends the active A-11 term with excerpt load-more filters", async () => {
    await searchGroupExcerpts(
      "readiness",
      "objective",
      "objective",
      12,
      { a11_term: "agency_priority_goal", limit: 10, offset: 20 }
    );

    expect(axiosMocks.get).toHaveBeenCalledWith(
      "/search/catalog/objective/12/excerpts",
      {
        params: {
          q: "readiness",
          entity_type: "objective",
          a11_term: "agency_priority_goal",
          limit: 10,
          offset: 20,
        },
        signal: undefined,
      }
    );
  });
});

describe("connections API client", () => {
  beforeEach(() => {
    axiosMocks.get.mockReset();
    axiosMocks.get.mockResolvedValue({ data: {} });
  });

  it("loads the published connection list for one document", async () => {
    const controller = new AbortController();
    axiosMocks.get.mockResolvedValueOnce({
      data: {
        document_id: 42,
        available: true,
        runs: [
          {
            id: 9,
            source_type: "congressional_budget_justification",
            provider: "usai",
            model: "reviewed-model",
            generation_mode: "usai",
            reviewer_provider: "usai",
            reviewer_model: "reviewed-model",
            reviewer_mode: "usai",
            published_at: "2026-08-13T12:00:00Z",
          },
        ],
      },
    });

    const response = await getDocumentConnections(42, undefined, controller.signal);

    expect(axiosMocks.get).toHaveBeenCalledWith("/documents/42/connections", {
      params: undefined,
      signal: controller.signal,
    });
    expect(axiosMocks.get).toHaveBeenCalledTimes(1);
    expect(response).toMatchObject({
      run_id: null,
      published_at: null,
      total: 0,
      connections: [],
      runs: [{ id: 9, run_id: 9 }],
    });
  });

  it("loads detail only from the selected connection endpoint", async () => {
    const controller = new AbortController();
    axiosMocks.get.mockResolvedValueOnce({
      data: {
        id: 501,
        connection_key: "plan:501",
        source_type: "strategic_plan",
      },
    });
    const detail = await getConnection(501, controller.signal);

    expect(axiosMocks.get).toHaveBeenCalledWith("/connections/501", {
      signal: controller.signal,
    });
    expect(detail).toMatchObject({
      evidence: [],
      scores: {},
      reviewer_outputs: [],
      adjudication: {},
    });
  });

  it("encodes a source-aware connection key in the detail endpoint", async () => {
    await getConnection("ai:department-of-justice:doj-0347");

    expect(axiosMocks.get).toHaveBeenCalledWith(
      "/connections/ai%3Adepartment-of-justice%3Adoj-0347",
      { signal: undefined }
    );
  });

  it("keeps the current search query in the CSV endpoint", () => {
    expect(documentConnectionsCsvUrl(42, "housing & recovery")).toBe(
      "/api/documents/42/connections.csv?q=housing+%26+recovery"
    );
    expect(
      documentConnectionsCsvUrl(
        42,
        "housing & recovery",
        "ai_use_case_inventory"
      )
    ).toBe(
      "/api/documents/42/connections.csv?q=housing+%26+recovery&source_type=ai_use_case_inventory"
    );
    expect(
      documentConnectionsCsvUrl(
        42,
        "opioid response",
        "congressional_budget_justification"
      )
    ).toBe(
      "/api/documents/42/connections.csv?q=opioid+response&source_type=congressional_budget_justification"
    );
  });

  it("keeps source PDF URLs on the reviewed document endpoint", () => {
    expect(documentPdfUrl(42)).toBe("/api/documents/42/pdf");
  });
});

describe("theme API adapters", () => {
  beforeEach(() => {
    axiosMocks.get.mockReset();
  });

  it("maps the OpenAPI theme summary names used by the UI", async () => {
    axiosMocks.get.mockResolvedValueOnce({
      data: [{ theme: "Delivery", goal_count: 3, agencies: ["GSA"] }],
    });

    await expect(getThemes()).resolves.toEqual([
      { name: "Delivery", count: 3, agencies: ["GSA"] },
    ]);
  });

  it("fills documented defaults while adapting theme goal summaries", async () => {
    axiosMocks.get.mockResolvedValueOnce({
      data: {
        theme: "Delivery",
        agencies: [
          {
            id: 1,
            name: "General Services Administration",
            abbreviation: null,
            goals: [{ id: 2, title: "Improve delivery", number: "1" }],
          },
        ],
      },
    });

    await expect(getThemeDetail("Delivery")).resolves.toEqual({
      theme: "Delivery",
      total_goals: 0,
      total_agencies: 0,
      agencies: [
        {
          id: 1,
          name: "General Services Administration",
          abbreviation: "",
          goals: [
            { id: 2, title: "Improve delivery", number: "1", objectives: [] },
          ],
        },
      ],
    });
  });
});
