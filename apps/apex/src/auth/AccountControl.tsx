import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function AccountControl() {
  const { authenticationEnabled, logout, status, team } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!authenticationEnabled || status !== "authenticated") return null;

  function signOut() {
    setIsSubmitting(true);
    void logout().catch(() => setIsSubmitting(false));
  }

  const label = isSubmitting ? "Signing out…" : "Sign out";
  if (team?.role === "team_admin") {
    return (
      <Popover>
        <PopoverTrigger className="inline-flex h-6 shrink-0 items-center gap-1 text-[10.5px] font-medium text-background/90 hover:text-background focus-visible:outline-offset-[-2px]">
          <UserRound className="size-3" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Team administrator</span>
          <ChevronDown className="size-3" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="end" className="p-0" aria-label="Team account">
          <div className="border-b p-4">
            <p className="font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground">
              Team administrator
            </p>
            <p className="mt-1 text-base font-semibold">{team.name}</p>
            <p className="text-sm text-muted-foreground">{team.organization}</p>
          </div>
          <div className="p-1">
            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start gap-2 px-3"
              disabled={isSubmitting}
              onClick={signOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              {label}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <button
      type="button"
      className="text-[10.5px] font-medium leading-[14px] text-background/90 underline-offset-2 hover:underline disabled:opacity-60"
      disabled={isSubmitting}
      onClick={signOut}
    >
      {label}
    </button>
  );
}
