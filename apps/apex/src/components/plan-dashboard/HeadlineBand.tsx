import { BarChart3, CircleCheck, Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { NormalizedMeasure } from "@/lib/measure-analytics";
import type { StakeholderNetwork } from "@/lib/stakeholder-network";
import { cn } from "@/lib/utils";
import { StakeholderArcDiagram } from "./StakeholderArcDiagram";

function StatInfo({ label, description }: { label: string; description: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`About ${label}`}
          className="absolute right-4 top-4 inline-flex h-6 w-6 items-center justify-center text-muted-foreground/40 transition-colors hover:text-muted-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-56 border-transparent bg-foreground text-xs leading-4 text-background">
        {/* Tooltips read as captions: no closing period. */}
        {description.replace(/\.\s*$/, "")}
      </TooltipContent>
    </Tooltip>
  );
}

export function StatTile({
  label,
  value,
  description,
  className,
  children,
  showInfo = true,
}: {
  label: string;
  value: string;
  description: string;
  className?: string;
  children?: React.ReactNode;
  showInfo?: boolean;
}) {
  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col justify-start gap-3 rounded-lg border p-5",
        className
      )}
    >
      <header>
        <p className="text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
          {label}
        </p>
        {showInfo ? <StatInfo label={label} description={description} /> : null}
      </header>
      <div>
        <p className="font-manuka text-5xl font-bold text-foreground">{value}</p>
        {children}
      </div>
    </article>
  );
}

// Thin stacked meter: metric share in the foreground ink, milestone share a
// lighter step of the same ramp, separated by a surface gap. Icon + count
// labels beneath carry the identity — never color alone.
function IndicatorMixTile({
  metric,
  milestone,
}: {
  metric: number;
  milestone: number;
}) {
  const total = metric + milestone;
  const metricPct = total > 0 ? (metric / total) * 100 : 0;
  return (
    <article className="relative flex min-w-0 flex-col justify-start gap-3 rounded-lg border p-5">
      <header>
        <p className="text-xs font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
          Indicator mix
        </p>
        <StatInfo
          label="indicator mix"
          description="Breakdown of metrics and milestones in the current view."
        />
      </header>
      <div>
        <div
          className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full"
          role="img"
          aria-label={`${metric} metrics, ${milestone} milestones`}
        >
          {metric > 0 ? (
            <span className="rounded-full bg-foreground" style={{ width: `${metricPct}%` }} />
          ) : null}
          {milestone > 0 ? (
            <span className="flex-1 rounded-full bg-foreground/25" />
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            {metric} {metric === 1 ? "metric" : "metrics"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {milestone} {milestone === 1 ? "milestone" : "milestones"}
          </span>
        </div>
      </div>
    </article>
  );
}

/**
 * The stat band reflects whatever measure set is on screen — the whole plan
 * unfiltered, or the current filter's slice — so all stats are computed from
 * the `measures` prop rather than plan-wide analytics.
 */
export function HeadlineBand({
  measures,
  measureNoun,
  network,
  showOwnership,
  onSelectStakeholder,
}: {
  measures: NormalizedMeasure[];
  measureNoun: string;
  network?: StakeholderNetwork | null;
  /** Decided plan-wide by the caller so filtering never changes the band's
   * layout — only the numbers and the diagram content. */
  showOwnership?: boolean;
  onSelectStakeholder?: (orgKey: string) => void;
}) {
  const total = measures.length;
  const goalCount = new Set(
    measures.filter((entry) => entry.goal).map((entry) => entry.goal!.id)
  ).size;
  const measuresLabel = "Measures";

  if (showOwnership && network) {
    return (
      <TooltipProvider delayDuration={150}>
        <section
          aria-label="Plan measurement summary"
          className="grid gap-3 lg:[grid-template-columns:13rem_minmax(0,1fr)]"
        >
          <div className="flex min-w-0 flex-col gap-3">
            <StatTile
              label={measuresLabel}
              value={String(total)}
              description={`Total ${measuresLabel.toLowerCase()} in the current view across ${goalCount} ${goalCount === 1 ? "goal" : "goals"}.`}
              className="flex-1"
            />
            <StatTile
              label="Organizations"
              value={String(network.totalOrgs)}
              description={`Distinct organizations tied to ${network.measuresWithStakeholders} ${
                network.measuresWithStakeholders === 1 ? measureNoun : `${measureNoun}s`
              } in the current view.`}
              className="flex-1"
            />
          </div>
          <article className="relative flex min-w-0 flex-col rounded-lg border">
            <header className="px-5 pt-5">
              <h3 className="text-[13px] font-cond font-semibold uppercase tracking-[0.02em] text-muted-foreground">
                Ownership
              </h3>
              <StatInfo
                label="organization ownership"
                description={`Organizations are connected when they share ${measureNoun}s; larger dots indicate greater involvement.`}
              />
            </header>
            {network.nodes.length > 0 ? (
              <StakeholderArcDiagram
                network={network}
                measureNoun={measureNoun}
                onSelectStakeholder={onSelectStakeholder}
              />
            ) : (
              <p className="flex min-h-44 flex-1 items-center justify-center px-5 pb-5 text-xs text-muted-foreground">
                No organizations tied to {measures.length === 1 ? "this" : "these"} {measures.length === 1 ? measureNoun : `${measureNoun}s`}.
              </p>
            )}
          </article>
        </section>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delayDuration={150}>
      <section aria-label="Plan measurement summary">
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
          <StatTile
            label={measuresLabel}
            value={String(total)}
            description={`Total ${measuresLabel.toLowerCase()} in the current view across ${goalCount} ${goalCount === 1 ? "goal" : "goals"}.`}
          />
          {/* One named organization does not need a chart, but its ownership
              assignment is still first-class plan data and belongs in stats. */}
          {network && network.totalOrgs > 0 ? (
            <StatTile
              label="Organizations"
              value={String(network.totalOrgs)}
              description={`Distinct organizations tied to ${network.measuresWithStakeholders} ${
                network.measuresWithStakeholders === 1 ? measureNoun : `${measureNoun}s`
              } in the current view.`}
            />
          ) : null}
        </div>
      </section>
    </TooltipProvider>
  );
}
