import type { ReactElement, ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  clearClientErrorReports,
  readClientErrorReports,
} from "@/lib/client-error-reporting";
import { AppErrorBoundary, RouteErrorBoundary } from "./AppErrorBoundary";

let renderer: ReactTestRenderer | undefined;

afterEach(() => {
  renderer?.unmount();
  renderer = undefined;
  vi.restoreAllMocks();
  clearClientErrorReports();
});

function boundary(children: ReactNode, resetKey = "/broken") {
  return (
    <MemoryRouter>
      <AppErrorBoundary resetKey={resetKey}>{children}</AppErrorBoundary>
    </MemoryRouter>
  );
}

describe("AppErrorBoundary", () => {
  it("catches render failures, hides technical details, and retries safely", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onError = vi.fn();
    let shouldFail = true;
    function RouteContent() {
      if (shouldFail) throw new Error("database-password=hunter2");
      return <p>Recovered route</p>;
    }

    act(() => {
      renderer = create(
        <MemoryRouter>
          <AppErrorBoundary resetKey="/broken" onError={onError}>
            <RouteContent />
          </AppErrorBoundary>
        </MemoryRouter>
      );
    });

    const failedMarkup = JSON.stringify(renderer!.toJSON());
    expect(failedMarkup).toContain("This page could not be displayed");
    expect(failedMarkup).toContain("We could not finish showing this view");
    expect(failedMarkup).not.toContain("hunter2");
    expect(onError).toHaveBeenCalledOnce();

    shouldFail = false;
    act(() => {
      renderer!.root.findByType("button").props.onClick();
    });

    expect(JSON.stringify(renderer!.toJSON())).toContain("Recovered route");
  });

  it("resets a failed boundary when navigation changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    function RouteContent({ route }: { route: string }) {
      if (route === "/broken") throw new Error("route failed");
      return <p>Healthy destination</p>;
    }

    act(() => {
      renderer = create(boundary(<RouteContent route="/broken" />));
    });
    expect(JSON.stringify(renderer!.toJSON())).toContain(
      "This page could not be displayed"
    );

    act(() => {
      renderer!.update(
        boundary(<RouteContent route="/healthy" />, "/healthy")
      );
    });

    expect(JSON.stringify(renderer!.toJSON())).toContain("Healthy destination");
  });

  it("records a secret-free local receipt for an unhandled route render", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    function BrokenRoute(): ReactElement {
      throw new Error("USAI_API_KEY=must-not-be-retained");
    }

    await act(async () => {
      renderer = create(
        <MemoryRouter>
          <RouteErrorBoundary>
            <BrokenRoute />
          </RouteErrorBoundary>
        </MemoryRouter>
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(readClientErrorReports()).toEqual([
      {
        category: "render",
        kind: "render",
        sequence: 1,
        source: "route.render",
        status: null,
      },
    ]);
    expect(JSON.stringify(readClientErrorReports())).not.toContain(
      "must-not-be-retained"
    );
  });
});
