import { useState } from "react";

import { useAuth } from "@/auth/AuthContext";

export function SignOutButton() {
  const { authenticationEnabled, logout, status } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!authenticationEnabled || status !== "authenticated") return null;

  return (
    <button
      type="button"
      className="text-[10.5px] font-medium leading-[14px] text-background/90 underline-offset-2 hover:underline disabled:opacity-60"
      disabled={isSubmitting}
      onClick={() => {
        setIsSubmitting(true);
        void logout().catch(() => setIsSubmitting(false));
      }}
    >
      {isSubmitting ? "Signing out…" : "Sign out"}
    </button>
  );
}
