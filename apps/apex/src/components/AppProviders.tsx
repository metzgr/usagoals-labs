import type { ReactNode } from "react";
import { AuthProvider } from "@/auth/AuthContext";
import { CitationProvider } from "@/components/CitationContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <CitationProvider>{children}</CitationProvider>
    </AuthProvider>
  );
}
