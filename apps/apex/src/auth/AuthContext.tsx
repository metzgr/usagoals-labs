import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import axios from "axios";

import {
  type AuthenticationStatus,
  getAuthenticationStatus,
  logout as requestLogout,
} from "@/api/client";

type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "unavailable";

type AuthContextValue = {
  authenticationEnabled: boolean;
  status: AuthStatus;
  displayName?: string;
  initials?: string;
  team: AuthenticationStatus["team"];
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<AuthenticationStatus>();

  useEffect(() => {
    let isCurrent = true;
    getAuthenticationStatus()
      .then((data) => {
        if (!isCurrent) return;
        setSession(data);
        setStatus(data.authenticated ? "authenticated" : "unauthenticated");
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          setStatus("unauthenticated");
          return;
        }
        setStatus("unavailable");
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await requestLogout();
    window.location.replace("/login");
  }, []);

  const value = useMemo(
    () => ({
      authenticationEnabled: session?.authentication_enabled ?? true,
      displayName: session?.authenticated ? session.displayName : undefined,
      initials: session?.authenticated ? session.initials : undefined,
      team: session?.authenticated ? session.team : undefined,
      logout,
      status,
    }),
    [session, logout, status],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return value;
}
