import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";

import { useAuth } from "./auth/AuthContext";
import { loginDestination, loginPath } from "./auth/navigation";
import { AppTopbar } from "./components/AppTopbar";
import { UsgBanner } from "./components/UsgBanner";
import Home from "./pages/Home";
import Login from "./pages/Login";
import { legacyCbjExplorePath } from "./lib/cbj-compat";
import { PageLoadingSpinner } from "./components/ui/loading-spinner";

const Explore = lazy(() => import("./pages/Explore"));
const Agencies = lazy(() => import("./pages/Agencies"));
const ThemeExplorer = lazy(() => import("./pages/ThemeExplorer"));
const PlansDashboard = lazy(() => import("./pages/PlansDashboard"));
const ApiReferencePage = lazy(() => import("./pages/ApiReference"));
const AgencyProfile = lazy(() => import("./pages/AgencyProfile"));
const Extraction = lazy(() => import("./pages/Extraction"));
const PressReleaseExplorer = lazy(() => import("./pages/PressReleaseExplorer"));
const PressReleaseAgency = lazy(() => import("./pages/PressReleaseAgency"));

function LegacyCbjRedirect() {
  const { agencyId } = useParams<{ agencyId: string }>();
  return <Navigate to={legacyCbjExplorePath(agencyId)} replace />;
}

function NotFound() {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-screen-xl flex-col items-center justify-center px-6 text-center">
      <p className="font-cond text-sm font-semibold uppercase tracking-[0.02em] text-muted-foreground">
        404
      </p>
      <h1 className="mt-2 font-cond text-3xl font-semibold text-foreground">
        Page not found
      </h1>
    </section>
  );
}

export default function App() {
  const location = useLocation();
  const { status, team } = useAuth();
  const isLoginPage = location.pathname === "/login";

  if (isLoginPage) {
    const next = loginDestination(location);
    const readerLogin = new URLSearchParams(location.search).get("reader") === "1";
    return (
      <main className="min-h-screen bg-background">
        <UsgBanner />
        {status === "authenticated" ? (
          <Navigate to={team?.role === "team_admin" ? "/" : next} replace />
        ) : (
          <Login next={next} readerLogin={readerLogin} />
        )}
      </main>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to={loginPath(location)} replace />;
  }

  if (status === "loading") {
    return (
      <main className="min-h-screen bg-background">
        <UsgBanner />
        <PageLoadingSpinner />
      </main>
    );
  }

  if (status === "unavailable") {
    return (
      <main className="min-h-screen bg-background">
        <UsgBanner />
        <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 text-center">
          <h1 className="font-cond text-3xl font-semibold text-foreground">
            Login status is unavailable
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Refresh the page or try again shortly.
          </p>
        </section>
      </main>
    );
  }

  // The homepage supplies its own nav; reading and corpus-search views use
  // their full canvas without the global nav.
  const hideTopbar =
    location.pathname === "/" ||
    location.pathname.startsWith("/extraction/") ||
    location.pathname === "/explore";

  return (
    <main className="min-h-dvh bg-background">
      <UsgBanner collapseOnPlanScroll={location.pathname.startsWith("/extraction/")} />
      {!hideTopbar && <AppTopbar />}
      <Suspense fallback={<PageLoadingSpinner />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/apps/*" element={<Navigate to="/" replace />} />
          <Route path="/usa-goals" element={<Navigate to="/" replace />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/explore/themes/:tag" element={<ThemeExplorer />} />
          <Route path="/explore/press-releases" element={<PressReleaseExplorer />} />
          <Route path="/explore/press-releases/:source" element={<PressReleaseAgency />} />
          <Route path="/agencies" element={<Agencies />} />
          <Route path="/agencies/:id" element={<AgencyProfile />} />
          <Route path="/api" element={<ApiReferencePage />} />
          <Route path="/plans/*" element={<Navigate to="/explore" replace />} />
          {/* PMA press-release matches dashboard, separated off of /plans. */}
          <Route path="/pma-matches" element={<PlansDashboard />} />
          <Route path="/search" element={<Navigate to="/explore" replace />} />
          <Route path="/extraction/:documentId" element={<Extraction />} />
          <Route path="/cbj" element={<LegacyCbjRedirect />} />
          <Route path="/cbj/:agencyId" element={<LegacyCbjRedirect />} />
          <Route path="/cbj/:agencyId/*" element={<LegacyCbjRedirect />} />
          <Route path="/cbj/*" element={<LegacyCbjRedirect />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </main>
  );
}
