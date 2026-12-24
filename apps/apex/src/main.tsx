import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { RouteErrorBoundary } from "./components/AppErrorBoundary";
import { AppProviders } from "./components/AppProviders";
import { installVitePreloadErrorRecovery } from "./lib/preload-error-recovery";
import "./index.css";

installVitePreloadErrorRecovery();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <RouteErrorBoundary>
        <AppProviders>
          <App />
        </AppProviders>
      </RouteErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
);
