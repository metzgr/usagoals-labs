import { useMemo, useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  Target,
  BarChart3,
  FileText,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Goal, Objective, Measure, StrategicPlanElement } from "../api/client";
import {
  attachedGoalsForElement,
  attachedGoalsForGoal,
  attachedGoalsForObjective,
  buildGoalHierarchy,
  type GoalHierarchy,
} from "@/lib/goal-hierarchy";

function trendBadgeClass(trend?: string): string {
  if (!trend) return "bg-taupe-100 text-taupe-500 hover:bg-taupe-100";
  const t = trend.toLowerCase();
  if (t === "improving" || t === "up")
    return "bg-emerald-100 text-emerald-700 hover:bg-emerald-100";
  if (t === "declining" || t === "down")
    return "bg-red-100 text-red-700 hover:bg-red-100";
  if (t === "stable")
    return "bg-amber-100 text-amber-700 hover:bg-amber-100";
  return "bg-taupe-100 text-taupe-500 hover:bg-taupe-100";
}

function trendLabel(trend?: string): string {
  if (!trend) return "Unknown";
  const t = trend.toLowerCase();
  if (t === "improving" || t === "up") return "Improving";
  if (t === "declining" || t === "down") return "Declining";
  if (t === "stable") return "Stable";
  return trend;
}

function MeasureCard({ measure }: { measure: Measure }) {
  return (
    <div className="ml-12 rounded-lg border bg-muted/30 p-3">
      <div className="flex items-center gap-2 mb-2">
        <BarChart3 className="w-4 h-4 text-muted-foreground" />
        <span className="text-sm font-medium">{measure.name}</span>
        <Badge className={trendBadgeClass(measure.trend)}>
          {trendLabel(measure.trend)}
        </Badge>
      </div>
      {measure.description && (
        <p className="text-xs text-muted-foreground mb-2 ml-6">
          {measure.description}
        </p>
      )}
      <div className="grid grid-cols-3 gap-3 ml-6 text-xs">
        <div>
          <span className="text-muted-foreground">Baseline</span>
          <p className="font-medium">
            {measure.baseline_value ?? "--"}
            {measure.unit ? ` ${measure.unit}` : ""}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Target</span>
          <p className="font-medium">
            {measure.target_value ?? "--"}
            {measure.unit ? ` ${measure.unit}` : ""}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Actual</span>
          <p className="font-medium">
            {measure.actual_value ?? "--"}
            {measure.unit ? ` ${measure.unit}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

function AttachedGoalNode({
  goal,
  hierarchy,
  onShowSource,
}: {
  goal: Goal;
  hierarchy: GoalHierarchy;
  onShowSource?: (goal: Goal) => void;
}) {
  const measures = goal.measures || [];
  const childGoals = attachedGoalsForGoal(hierarchy, goal.id);
  return (
    <div className="border-t pt-3" data-attached-goal-id={goal.id}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" className="min-w-0 text-left" onClick={() => onShowSource?.(goal)}>
          <div className="text-xs font-medium text-muted-foreground">
            {goal.alias || (goal.number ? `Goal ${goal.number}` : "Goal")}
          </div>
          <div className="mt-1 text-sm font-semibold">{goal.title}</div>
        </button>
      </div>
      {measures.length > 0 ? (
        <div className="mt-2 space-y-2">
          {measures.map((measure) => <MeasureCard key={measure.id} measure={measure} />)}
        </div>
      ) : null}
      {childGoals.length > 0 ? (
        <div className="mt-3 space-y-3">
          {childGoals.map((child) => (
            <AttachedGoalNode
              key={child.id}
              goal={child}
              hierarchy={hierarchy}
              onShowSource={onShowSource}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ElementNode({
  element,
  hierarchy,
  onShowSource,
}: {
  element: StrategicPlanElement;
  hierarchy: GoalHierarchy;
  onShowSource?: (goal: Goal) => void;
}) {
  const attached = attachedGoalsForElement(hierarchy, element.id);
  const children = element.children || [];
  const measures = element.measures || [];
  if (attached.length === 0 && children.length === 0 && measures.length === 0) return null;
  return (
    <div className="ml-12 rounded-lg border bg-muted/20 p-3">
      <div className="text-xs font-medium text-muted-foreground">
        {element.agency_label || element.element_type.replace(/_/g, " ")}
      </div>
      <div className="mt-1 text-sm">{element.title || element.description || element.text_value}</div>
      {measures.length > 0 ? (
        <div className="mt-2 space-y-2">
          {measures.map((measure) => <MeasureCard key={measure.id} measure={measure} />)}
        </div>
      ) : null}
      {children.map((child) => (
        <ElementNode
          key={child.id}
          element={child}
          hierarchy={hierarchy}
          onShowSource={onShowSource}
        />
      ))}
      {attached.length > 0 ? (
        <div className="mt-3 space-y-3">
          {attached.map((goal) => (
            <AttachedGoalNode
              key={goal.id}
              goal={goal}
              hierarchy={hierarchy}
              onShowSource={onShowSource}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function elementHasAttachedGoals(hierarchy: GoalHierarchy, element: StrategicPlanElement): boolean {
  return (
    attachedGoalsForElement(hierarchy, element.id).length > 0 ||
    (element.children || []).some((child) => elementHasAttachedGoals(hierarchy, child))
  );
}

function ObjectiveNode({
  objective,
  hierarchy,
  onShowSource,
}: {
  objective: Objective;
  hierarchy: GoalHierarchy;
  onShowSource?: (goal: Goal) => void;
}) {
  const [open, setOpen] = useState(false);
  const hasMeasures = objective.measures && objective.measures.length > 0;
  const attached = attachedGoalsForObjective(hierarchy, objective.id);
  const elementsWithAttachedGoals = (objective.plan_elements || []).filter(
    (element) => elementHasAttachedGoals(hierarchy, element)
  );
  const hasChildren = hasMeasures || attached.length > 0 || elementsWithAttachedGoals.length > 0;

  return (
    <div className="ml-8">
      <button
        onClick={() => hasChildren && setOpen(!open)}
        className={`flex items-center gap-2 py-1.5 text-sm w-full text-left ${
          hasChildren
            ? "cursor-pointer hover:text-foreground"
            : "cursor-default"
        }`}
      >
        {hasChildren ? (
          open ? (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          )
        ) : (
          <span className="w-4" />
        )}
        <span className="font-medium">
          {objective.number ? `${objective.number}. ` : ""}
          {objective.title}
        </span>
      </button>
      {objective.description && (
        <p className="text-xs text-muted-foreground ml-10">
          {objective.description}
        </p>
      )}
      {open && hasChildren && (
        <div className="space-y-2 mt-1 mb-2">
          {(objective.measures || []).map((m) => (
            <MeasureCard key={m.id} measure={m} />
          ))}
          {elementsWithAttachedGoals.map((element) => (
            <ElementNode
              key={element.id}
              element={element}
              hierarchy={hierarchy}
              onShowSource={onShowSource}
            />
          ))}
          {attached.length > 0 ? (
            <div className="ml-12 space-y-3">
              {attached.map((goal) => (
                <AttachedGoalNode
                  key={goal.id}
                  goal={goal}
                  hierarchy={hierarchy}
                  onShowSource={onShowSource}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function GoalNode({
  goal,
  hierarchy,
  onShowSource,
}: {
  goal: Goal;
  hierarchy: GoalHierarchy;
  onShowSource?: (goal: Goal) => void;
}) {
  const [open, setOpen] = useState(false);
  const attached = attachedGoalsForGoal(hierarchy, goal.id);
  const directMeasures = goal.measures || [];
  const hasChildren =
    (goal.objectives && goal.objectives.length > 0) ||
    attached.length > 0 ||
    directMeasures.length > 0;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start gap-2">
          <button
            onClick={() => hasChildren && setOpen(!open)}
            className={`mt-0.5 ${hasChildren ? "cursor-pointer" : "cursor-default"}`}
          >
            {hasChildren ? (
              open ? (
                <ChevronDown className="w-5 h-5 text-muted-foreground" />
              ) : (
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              )
            ) : (
              <span className="w-5 inline-block" />
            )}
          </button>
          <Target className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold text-sm">
                {goal.number ? `Goal ${goal.number}: ` : ""}
                {goal.title}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                className="flex-shrink-0 text-xs h-7"
                data-goal-id={goal.id}
                data-document-id={goal.source}
                data-source-page=""
                data-highlight-text={goal.title}
                onClick={(e) => {
                  e.stopPropagation();
                  onShowSource?.(goal);
                }}
              >
                <FileText className="w-3 h-3 mr-1" />
                Show source
              </Button>
            </div>
            {goal.description && (
              <p className="text-xs text-muted-foreground mt-1">
                {goal.description}
              </p>
            )}
          </div>
        </div>

        {open && hasChildren && (
          <div className="mt-3 border-t pt-3 space-y-1">
            {directMeasures.length > 0 ? (
              <div className="space-y-2">
                {directMeasures.map((measure) => (
                  <MeasureCard key={measure.id} measure={measure} />
                ))}
              </div>
            ) : null}
            {goal.objectives.map((objective) => (
              <ObjectiveNode
                key={objective.id}
                objective={objective}
                hierarchy={hierarchy}
                onShowSource={onShowSource}
              />
            ))}
            {attached.length > 0 ? (
              <div className="ml-8 space-y-3">
                {attached.map((child) => (
                  <AttachedGoalNode
                    key={child.id}
                    goal={child}
                    hierarchy={hierarchy}
                    onShowSource={onShowSource}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface GoalTreeProps {
  goals: Goal[];
  hierarchy?: GoalHierarchy;
  onShowSource?: (goal: Goal) => void;
}

export default function GoalTree({ goals, hierarchy: providedHierarchy, onShowSource }: GoalTreeProps) {
  const hierarchy = useMemo(
    () => providedHierarchy || buildGoalHierarchy(goals),
    [goals, providedHierarchy]
  );
  if (goals.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No goals extracted yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {hierarchy.rootGoals.map((goal) => (
        <GoalNode
          key={goal.id}
          goal={goal}
          hierarchy={hierarchy}
          onShowSource={onShowSource}
        />
      ))}
    </div>
  );
}
