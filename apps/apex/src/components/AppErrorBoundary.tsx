import {
  Component,
  Fragment,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { Link, useLocation } from "react-router-dom";

type AppErrorBoundaryProps = {
  children: ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  resetKey: string;
};

type AppErrorBoundaryState = {
  failed: boolean;
  recoveryAttempt: number;
};

export function AppFailureFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-background px-6 py-16"
      data-app-failure-fallback=""
    >
      <section
        className="w-full max-w-xl border border-border bg-card p-8 text-center shadow-sm sm:p-12"
        role="alert"
      >
        <p className="font-cond text-sm font-semibold uppercase tracking-[0.04em] text-muted-foreground">
          USA Goals
        </p>
        <h1 className="mt-3 font-cond text-3xl font-semibold text-foreground">
          This page could not be displayed
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-muted-foreground">
          We could not finish showing this view. Try loading it again, or return
          to the homepage.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            type="button"
            onClick={onRetry}
          >
            Try again
          </button>
          <Link
            className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            to="/"
          >
            Return home
          </Link>
        </div>
      </section>
    </main>
  );
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { failed: false, recoveryAttempt: 0 };

  static getDerivedStateFromError(): Partial<AppErrorBoundaryState> {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  componentDidUpdate(previousProps: AppErrorBoundaryProps): void {
    if (previousProps.resetKey !== this.props.resetKey && this.state.failed) {
      this.reset();
    }
  }

  private reset = () => {
    this.setState((current) => ({
      failed: false,
      recoveryAttempt: current.recoveryAttempt + 1,
    }));
  };

  render() {
    if (this.state.failed) return <AppFailureFallback onRetry={this.reset} />;
    return (
      <Fragment key={this.state.recoveryAttempt}>{this.props.children}</Fragment>
    );
  }
}

function reportRouteRenderError(error: Error): void {
  // Keep error reporting out of the initial route bundle; a reporting failure
  // must never replace the already-rendered recovery UI.
  void import("@/lib/client-error-reporting")
    .then(({ reportClientError }) => {
      reportClientError("route.render", error, "render");
    })
    .catch(() => undefined);
}

export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  const resetKey = `${location.pathname}${location.search}${location.hash}`;
  return (
    <AppErrorBoundary
      resetKey={resetKey}
      onError={reportRouteRenderError}
    >
      {children}
    </AppErrorBoundary>
  );
}
