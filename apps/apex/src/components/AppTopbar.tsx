import { Menu } from "lucide-react";
import { NavLink } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

function desktopLinkClass(isActive: boolean) {
  return cn(
    "relative inline-flex h-16 items-center px-1 text-sm font-medium",
    isActive
      ? "z-10 text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-foreground"
      : "text-muted-foreground hover:text-foreground"
  );
}

function mobileLinkClass(isActive: boolean) {
  return cn(
    "block border-l-4 py-2 pl-3 pr-4 text-base font-medium",
    isActive
      ? "border-foreground bg-accent text-foreground"
      : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground"
  );
}

export function AppTopbar() {
  return (
    <nav className="relative bg-background after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="relative flex h-16 justify-between">
          <div className="absolute inset-y-0 left-0 flex items-center sm:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open main menu"
                  className="relative inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <Menu className="size-6" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="top"
                className="border-x-0 border-b border-border bg-background px-0 pb-4 pt-16 text-foreground shadow-none"
              >
                <SheetTitle className="sr-only">Main menu</SheetTitle>
                <div className="flex flex-col gap-1 pt-2">
                  <SheetClose asChild>
                    <NavLink to="/explore" className={({ isActive }) => mobileLinkClass(isActive)}>
                      Explore
                    </NavLink>
                  </SheetClose>
                </div>
              </SheetContent>
            </Sheet>
          </div>

          <div className="flex flex-1 items-center justify-center sm:items-stretch sm:justify-start">
            <div className="hidden sm:flex sm:h-full sm:gap-8">
              <NavLink to="/explore" className={({ isActive }) => desktopLinkClass(isActive)}>
                Explore
              </NavLink>
            </div>
          </div>

          <div className="absolute inset-y-0 right-0 flex items-center pr-2 sm:static sm:inset-auto sm:ml-6 sm:pr-0" />
        </div>
      </div>
    </nav>
  );
}
