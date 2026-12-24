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
  getAuthenticationStatus,
  logout as requestLogout,
} from "@/api/client";

type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "unavailable";

type AuthContextValue = {
  authenticationEnabled: boolean;
  status: AuthStatus;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [authenticationEnabled, setAuthenticationEnabled] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    getAuthenticationStatus()
      .then((data) => {
        if (!isCurrent) return;
        setAuthenticationEnabled(data.authentication_enabled);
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
    window.location.assign("/login");
  }, []);

  const value = useMemo(
    () => ({ authenticationEnabled, logout, status }),
    [authenticationEnabled, logout, status],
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
