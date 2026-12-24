import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  getAgencies: vi.fn(),
  getPlanSummary: vi.fn(),
  getPressReleaseSources: vi.fn(),
}));

vi.mock("@/api/client", () => apiMocks);

import {
  clearClientErrorReports,
  readClientErrorReports,
  type ClientErrorSource,
} from "@/lib/client-error-reporting";
import Agencies from "./Agencies";
import PlansDashboard from "./PlansDashboard";
import PressReleaseExplorer from "./PressReleaseExplorer";

type RouteCase = {
  emptyResponse: unknown;
  emptyText: string;
  render: () => ReactElement;
  request: ReturnType<typeof vi.fn>;
  source: ClientErrorSource;
};

const routeCases: [string, RouteCase][] = [
  [
    "Agency Directory",
    {
      emptyResponse: [],
      emptyText: "No agencies found.",
      render: () => <Agencies />,
      request: apiMocks.getAgencies,
      source: "route.agencies.load",
    },
  ],
  [
    "Plans summary",
    {
      emptyResponse: {
        agencies: [],
        agency_count: 0,
        goal_count: 0,
        match_count: 0,
        objective_count: 0,
        plan_count: 0,
      },
      emptyText: "No agency summaries are available.",
      render: () => <PlansDashboard />,
      request: apiMocks.getPlanSummary,
      source: "route.plans.load",
    },
  ],
  [
    "Press Releases",
    {
      emptyResponse: [],
      emptyText: "No press release sources found.",
      render: () => <PressReleaseExplorer />,
      request: apiMocks.getPressReleaseSources,
      source: "route.press-releases.load",
    },
  ],
];

let renderer: ReactTestRenderer | undefined;

function routed(element: ReactElement) {
  return <MemoryRouter>{element}</MemoryRouter>;
}

function markup(): string {
  return JSON.stringify(renderer?.toJSON());
}

async function renderAndFlush(element: ReactElement) {
  await act(async () => {
    renderer = create(routed(element));
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  renderer?.unmount();
  renderer = undefined;
  vi.resetAllMocks();
  clearClientErrorReports();
});

describe.each(routeCases)("%s request states", (_name, route) => {
  it("shows a loading status and aborts work when the route unmounts", () => {
    route.request.mockImplementationOnce(
      () => new Promise(() => undefined)
    );

    act(() => {
      renderer = create(routed(route.render()));
    });

    expect(markup()).toContain("Loading page");
    const signal = route.request.mock.calls[0][0] as AbortSignal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);

    act(() => renderer!.unmount());
    renderer = undefined;
    expect(signal.aborted).toBe(true);
    expect(readClientErrorReports()).toHaveLength(0);
  });

  it("renders a distinct empty state after a successful response", async () => {
    route.request.mockResolvedValueOnce(route.emptyResponse);

    await renderAndFlush(route.render());

    expect(markup()).toContain(route.emptyText);
    expect(markup()).not.toContain("Try again");
  });

  it("hides technical details, records safe metadata, and retries", async () => {
    route.request.mockRejectedValueOnce({
      message: "USAI_API_KEY=do-not-render",
      response: { data: { detail: "private source text" }, status: 503 },
    });

    await renderAndFlush(route.render());

    expect(markup()).toContain("The service is temporarily unavailable");
    expect(markup()).toContain("Try again");
    expect(markup()).not.toContain("do-not-render");
    expect(markup()).not.toContain("private source text");
    expect(readClientErrorReports()).toEqual([
      {
        category: "server",
        kind: "request",
        sequence: 1,
        source: route.source,
        status: 503,
      },
    ]);

    route.request.mockResolvedValueOnce(route.emptyResponse);
    const retryButton = renderer!.root
      .findAllByType("button")
      .find((button) => button.props.children === "Try again");
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton!.props.onClick();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(route.request).toHaveBeenCalledTimes(2);
    expect(markup()).toContain(route.emptyText);
  });
});
