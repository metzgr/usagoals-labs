import { GoalNumberCircle } from "@/components/plan-dashboard/shared";

export function PlanRelationshipCard({
  goalNumber,
  goalTitle,
  objectiveNumber,
  objectiveTitle,
  rationale,
}: {
  goalNumber?: string | null;
  goalTitle: string;
  objectiveNumber?: string | null;
  objectiveTitle: string;
  rationale?: string | null;
}) {
  return (
    <section aria-label="Plan alignment" data-plan-relationship-card>
      <div className="flex items-start gap-3 rounded-lg border border-border px-[13px] py-2.5">
        <GoalNumberCircle
          number={goalNumber}
          className="h-5 min-w-5 px-0 text-[11px]"
        />
        <p className="min-w-0 pt-0.5 text-sm font-semibold leading-5 text-foreground">
          {goalTitle}
        </p>
      </div>
      <div className="relative pl-[44px] pt-3">
        <span
          aria-hidden="true"
          className="absolute left-[25px] top-0 h-3.5 w-px bg-border"
        />
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-[19px] top-0 h-4 w-[18px] rounded-bl-xl border-b border-l border-border"
          />
          <div
            className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-0.5"
            data-plan-objective-row
          >
            <div className="self-start pb-1 pl-2 pr-0" aria-hidden="true">
              <span className="mt-[2px] block text-[11px] font-medium leading-5 text-muted-foreground">
                {objectiveNumber?.trim() || "O"}
              </span>
            </div>
            <div className="min-w-0 px-1.5 py-[2px]">
              <p className="text-[13px] font-medium leading-[1.25] text-foreground">
                {objectiveTitle}
              </p>
              {rationale ? (
                <p
                  className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-5 text-muted-foreground"
                  data-plan-alignment-rationale
                >
                  {rationale}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
