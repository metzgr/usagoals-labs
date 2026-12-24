import { BookOpen } from "lucide-react";
import { Link } from "react-router-dom";

import { CardFooter } from "@/components/ui/card";
import { CursorTooltip } from "@/components/ui/cursor-tooltip";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

export function GoalTrackerCardFooter({
  agencyName,
  planTitle,
  planHref,
  divideBelow = false,
}: {
  agencyName: string;
  planTitle: string;
  planHref: string;
  divideBelow?: boolean;
}) {
  return (
    <div
      className={cn("relative z-10 shrink-0", !divideBelow && "mt-auto")}
      data-card-source-banner
    >
      <Separator className="transition-colors group-hover/card:bg-taupe-400/70" />
      <CursorTooltip content="Go to plan">
        {(triggerProps) => (
          <Link
            to={planHref}
            aria-label={`Open source plan: ${planTitle}`}
            className="group/footer block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            {...triggerProps}
          >
            <CardFooter className="justify-between gap-3 px-4 pb-3 pt-2.5">
              <div className="min-w-0">
                <p className="truncate font-sans text-[13px] font-medium leading-[18px] decoration-1 underline-offset-4 group-hover/footer:underline">
                  {planTitle}
                </p>
                <p className="truncate text-[11px] leading-4 text-muted-foreground">{agencyName}</p>
              </div>
              <div
                className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-transparent transition-colors group-hover/footer:border-card group-hover/footer:bg-card"
                aria-hidden="true"
              >
                <BookOpen className="size-3.5 text-muted-foreground transition-colors group-hover/footer:text-foreground" />
              </div>
            </CardFooter>
          </Link>
        )}
      </CursorTooltip>
      {divideBelow ? (
        <Separator className="transition-colors group-hover/card:bg-taupe-400/70" />
      ) : null}
    </div>
  );
}
