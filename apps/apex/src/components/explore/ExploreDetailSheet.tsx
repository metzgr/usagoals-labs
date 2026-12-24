import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import {
  getDocument,
  getGoal,
  getMeasureDetail,
  getObjectiveDetail,
  searchCatalog,
  type Goal,
  type Measure,
  type Objective,
  type ObjectiveDetail,
  type SearchCatalogGroup,
  type StrategicPlanElement,
} from "@/api/client";
import { TruncatedNarrative } from "@/components/narrative/TruncatedNarrative";
import { MeasureDetailSheet } from "@/components/plan-dashboard/MeasureDetailSheet";
import { MeasureTrendCard } from "@/components/plan-profile/MeasureTrendCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineLoadingSpinner } from "@/components/ui/loading-spinner";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { normalizeMeasure } from "@/lib/measure-analytics";
import { cn } from "@/lib/utils";

function kindLabel(kind: SearchCatalogGroup["kind"]) {
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

function ChildList({
  heading,
  items,
  titleClassName = "text-sm font-medium leading-5 text-foreground",
}: {
  heading: string;
  items: Array<{
    key: string | number;
    number?: string | null;
    title: string;
    meta?: string;
    href?: string;
  }>;
  titleClassName?: string;
}) {
  if (items.length === 0) return null;
  // Column width follows the longest number in this list — "1" shouldn't
  // reserve the room "1.10" needs.
  const longestNumber = Math.max(...items.map((item) => item.number?.length ?? 0));
  const numberWidth = longestNumber > 2 ? "w-8" : "w-4";
  return (
    <section>
      <h3 className="font-cond text-sm font-semibold uppercase tracking-[0.02em] text-muted-foreground">
        {heading}
      </h3>
      <ul className="mt-2 divide-y divide-border/60">
        {items.map((item) => {
          const content = (
            <>
              {item.number ? (
                <span
                  className={cn(
                    "shrink-0 font-cond text-xs font-medium uppercase tracking-[0.02em] leading-5 tabular-nums text-muted-foreground",
                    numberWidth
                  )}
                >
                  {item.number}
                </span>
              ) : null}
              <div className="min-w-0">
                <p
                  className={cn(
                    titleClassName,
                    item.href &&
                      "decoration-1 underline-offset-4 group-hover/child:underline group-focus-visible/child:underline"
                  )}
                >
                  {item.title}
                </p>
                {item.meta ? (
                  <p className="text-xs leading-4 text-muted-foreground">{item.meta}</p>
                ) : null}
              </div>
            </>
          );
          return (
            <li key={item.key}>
              {item.href ? (
                <Link
                  to={item.href}
                  className="group/child flex items-start gap-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {content}
                </Link>
              ) : (
                <div className="flex items-start gap-2 py-2">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function buildPlanBodyCatalogFilters(documentId: number) {
  return {
    document_id: documentId,
    group_kind: "goal" as const,
    topline_goals_only: true,
    group_limit: 100,
  };
}

function PlanBody({ group }: { group: SearchCatalogGroup }) {
  const [goals, setGoals] = useState<SearchCatalogGroup[] | null>(null);
  const [mission, setMission] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setGoals(null);
    searchCatalog(undefined, buildPlanBodyCatalogFilters(group.document_id))
      .then((response) => {
        if (active) setGoals(response.groups);
      })
      .catch(() => {
        if (active) setGoals([]);
      });
    return () => {
      active = false;
    };
  }, [group.document_id]);

  useEffect(() => {
    let active = true;
    setMission(null);
    getDocument(group.document_id)
      .then((document) => {
        if (active) setMission(document.mission || null);
      })
      .catch(() => {
        if (active) setMission(null);
      });
    return () => {
      active = false;
    };
  }, [group.document_id]);

  if (goals === null) return <SheetLoading />;
  return (
    <div className="flex flex-col gap-6">
      {mission ? (
        <section>
          <h3 className="font-cond text-sm font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            Mission
          </h3>
          <p className="mt-2 font-serif text-lg font-medium italic leading-8 text-foreground/75">
            {mission}
          </p>
        </section>
      ) : null}
      <ChildList
        heading="Goals"
        titleClassName="font-cond text-lg font-semibold leading-6 text-foreground"
        items={goals.map((goal) => ({
          key: goal.id,
          number: goal.number,
          title: goal.title,
          href: goal.profile_href,
        }))}
      />
    </div>
  );
}

function GoalBody({ group }: { group: SearchCatalogGroup }) {
  const [goal, setGoal] = useState<Goal | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    setGoal(undefined);
    getGoal(group.id)
      .then((data) => {
        if (active) setGoal(data);
      })
      .catch(() => {
        if (active) setGoal(null);
      });
    return () => {
      active = false;
    };
  }, [group.id]);

  if (goal === undefined) return <SheetLoading />;
  if (goal === null) return <SheetUnavailable />;
  return (
    <div className="flex flex-col gap-6">
      {goal.description ? (
        <TruncatedNarrative
          text={goal.description}
          truncate={
            (goal.objectives ?? []).length > 0 || (goal.measures ?? []).length > 0
          }
          className="font-serif text-lg font-medium italic leading-8 text-foreground/75"
        />
      ) : null}
      <ChildList
        heading="Objectives"
        items={(goal.objectives ?? []).map((objective) => ({
          key: objective.id,
          number: objective.number,
          title: objective.title,
          href: `/extraction/${group.document_id}#objective-${objective.id}`,
        }))}
      />
      <ChildList
        heading="Measures"
        items={(goal.measures ?? []).map((measure) => ({
          key: measure.id,
          title: measure.name,
          meta: measure.unit ?? undefined,
          href: `/extraction/${group.document_id}#indicator-${measure.id}`,
        }))}
      />
    </div>
  );
}

function ObjectiveBody({ group }: { group: SearchCatalogGroup }) {
  const [objective, setObjective] = useState<ObjectiveDetail | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    setObjective(undefined);
    getObjectiveDetail(group.id)
      .then((data) => {
        if (active) setObjective(data);
      })
      .catch(() => {
        if (active) setObjective(null);
      });
    return () => {
      active = false;
    };
  }, [group.id]);

  if (objective === undefined) return <SheetLoading />;
  if (objective === null) return <SheetUnavailable />;
  return (
    <div className="flex flex-col gap-6">
      {objective.description ? (
        <TruncatedNarrative
          text={objective.description}
          truncate={(objective.measures ?? []).length > 0}
          className="font-serif text-lg font-medium italic leading-8 text-foreground/75"
        />
      ) : null}
      <ChildList
        heading="Measures"
        items={(objective.measures ?? []).map((measure) => ({
          key: measure.id,
          title: measure.name,
          meta: measure.unit ?? undefined,
          href: `/extraction/${group.document_id}#indicator-${measure.id}`,
        }))}
      />
    </div>
  );
}

/**
 * Measures reuse the plan dashboard's detail sheet verbatim — the parent
 * goal/objective/element are synthesized from the measure's embedded
 * context so the sheet's hierarchy rows read the same as on a plan page.
 */
function MeasureSheet({
  group,
  onOpenChange,
}: {
  group: SearchCatalogGroup;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const [measure, setMeasure] = useState<Measure | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    getMeasureDetail(group.id)
      .then((data) => {
        if (active) setMeasure(data);
      })
      .catch(() => {
        if (active) setMeasure(null);
      });
    return () => {
      active = false;
    };
  }, [group.id]);

  const goal = measure?.goal_title
    ? ({ id: measure.goal_id ?? 0, title: measure.goal_title, number: measure.goal_number } as Goal)
    : undefined;
  const objective = measure?.objective_title
    ? ({
        id: measure.objective_id ?? 0,
        title: measure.objective_title,
        number: measure.objective_number,
        measures: [],
      } as unknown as Objective)
    : undefined;
  const element = measure?.element_title
    ? ({
        id: measure.strategic_plan_element_id ?? 0,
        title: measure.element_title,
        element_type: measure.element_type ?? "element",
        agency_label: measure.element_agency_label,
      } as unknown as StrategicPlanElement)
    : undefined;

  return (
    <MeasureDetailSheet
      entry={measure ? normalizeMeasure(measure, { goal, objective, element }) : null}
      measureNoun="measure"
      onOpenChange={onOpenChange}
      onGoToNarrative={() => navigate(group.profile_href)}
      goToLabel="Go to measure"
      pendingTitle={group.title}
      loadingContent={measure === undefined ? <SheetLoading /> : <SheetUnavailable />}
      renderMeasureTrend={(trendMeasure) => (
        <MeasureTrendCard
          measure={trendMeasure}
          showHeader={false}
          showStats={false}
          className="bg-muted/60 px-6"
        />
      )}
    />
  );
}

function SheetLoading() {
  return (
    <div className="flex min-h-32 items-center justify-center">
      <InlineLoadingSpinner className="size-4" />
    </div>
  );
}

function SheetUnavailable() {
  return <p className="text-sm text-muted-foreground">Details could not be loaded.</p>;
}

/**
 * Right-hand drawer for Explore catalog cards, patterned on the measures
 * page's detail sheet: header identity, kind-specific body, and a sticky
 * footer that jumps to the object's home in the plan.
 */
export function ExploreDetailSheet({
  group,
  onOpenChange,
}: {
  group: SearchCatalogGroup | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!group) return <Sheet open={false} onOpenChange={onOpenChange} />;

  if (group.kind === "measure") {
    return <MeasureSheet group={group} onOpenChange={onOpenChange} />;
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl"
      >
        {/* One explicit stack — no space-y default fighting per-element
            overrides. The byline band bleeds to the sheet edges (-mx-6)
            while px-6 keeps its text on the title's left edge. */}
        <SheetHeader className="space-y-0 p-6 pb-0 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{kindLabel(group.kind)}</Badge>
          </div>
          <SheetTitle className="!mt-3 font-manuka text-5xl font-bold leading-[1.1] text-foreground">
            {group.title}
          </SheetTitle>
          <p className="!-mx-6 !mt-4 flex flex-wrap items-center border-y border-taupe-400/70 px-6 py-2.5 font-cond text-xs font-semibold uppercase tracking-[0.02em] text-muted-foreground">
            <span>{group.document_title}</span>
            {group.agency_name ? (
              <>
                <span
                  aria-hidden="true"
                  className="mx-2 inline-block size-1 shrink-0 rounded-full bg-foreground"
                />
                <span>{group.agency_name}</span>
              </>
            ) : null}
          </p>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-6 p-6 pt-5">
          {group.kind === "plan" ? (
            <PlanBody group={group} />
          ) : null}
          {group.kind === "goal" ? <GoalBody group={group} /> : null}
          {group.kind === "objective" ? <ObjectiveBody group={group} /> : null}
        </div>

        <SheetFooter className="sticky bottom-0 border-t border-taupe-400/70 bg-background p-4">
          <Button asChild type="button" className="w-full gap-2 text-base font-medium">
            <Link to={group.profile_href}>
              Go to {group.kind}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
