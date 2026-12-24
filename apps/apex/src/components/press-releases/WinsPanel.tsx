import { useEffect, useMemo, useState } from "react";
import { BarChart3, Building2, FileText, Loader2, MapPin, Quote, Search, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getPressReleaseSources,
  getPressReleaseWins,
  type PressReleaseSourceSummary,
  type PressReleaseWinItem,
} from "@/api/client";
import type { ArticleSelection } from "@/pages/PlanProfile";
import { cn } from "@/lib/utils";
import { ImpactSection } from "@/components/press-releases/ImpactSection";

const SOURCE_ALIASES: Record<string, string> = {
  usdt: "treas",
};

type WinsPanelProps = {
  agencyName?: string | null;
  agencyAbbreviation?: string | null;
  selection?: ArticleSelection;
  className?: string;
};

function normalized(value?: string | null) {
  return (value || "").trim().toLowerCase();
}

function normalizedAgencyKey(value?: string | null) {
  return normalized(value)
    .replace(/[.,]/g, " ")
    .replace(/\b(u\.?s\.?|united states|us)\b/g, " ")
    .replace(/\b(department|dept|agency|administration|office|bureau)\b/g, " ")
    .replace(/\bof\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveSourceKey(requested: string, sources: PressReleaseSourceSummary[]) {
  const requestedKey = normalizedAgencyKey(SOURCE_ALIASES[normalized(requested)] || requested);
  if (!requestedKey) return null;
  const exact = sources.find((source) => normalizedAgencyKey(source.source) === requestedKey);
  return exact?.source ?? null;
}

function formatDate(value?: string | null) {
  if (!value) return "Date unknown";
  return value;
}

// The extraction pipeline occasionally writes the literal string "n/a"
// instead of leaving these fields empty; treat that the same as missing data.
function cleanText(value?: string | null) {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "n/a") return null;
  return trimmed;
}

const ELEMENT_TYPE_LABELS: Record<string, string> = {
  objective_statement: "Objective Statement",
  goal_statement: "Goal Statement",
  sub_objective: "Sub-objective",
  subgoal: "Subgoal",
  critical_initiative: "Critical Initiative",
  how_statement: "How Statement",
  why_statement: "Why Statement",
  desired_outcome: "Desired Outcome",
  learning_agenda_question: "Learning Agenda Question",
  callout: "Callout",
};

function humanizeElementType(type?: string | null) {
  if (!type) return "Objective";
  return (
    ELEMENT_TYPE_LABELS[type] ||
    type
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  );
}

function elementLabel(win: PressReleaseWinItem) {
  const kind = humanizeElementType(win.element_type);
  return win.element_number ? `${kind} ${win.element_number}` : kind;
}

const MATCH_CONFIDENCE_CLASSES: Record<string, string> = {
  low: "bg-yellow-200 text-yellow-800 hover:bg-yellow-200",
  medium: "bg-green-200 text-green-800 hover:bg-green-200",
  high: "bg-green-700 text-white hover:bg-green-700",
};

function ConfidenceBadge({ confidence }: { confidence?: string | null }) {
  const level = (confidence || "").toLowerCase();
  const label = confidence
    ? confidence.charAt(0).toUpperCase() + confidence.slice(1).toLowerCase()
    : "Unknown";
  const classes = MATCH_CONFIDENCE_CLASSES[level] || "bg-secondary text-secondary-foreground";
  return <Badge className={cn("whitespace-nowrap", classes)}>{label} confidence</Badge>;
}

const CONFIDENCE_VARIANTS: Record<string, "default" | "secondary" | "outline"> = {
  high: "default",
  medium: "secondary",
  low: "outline",
};

function statConfidenceVariant(confidence?: string | null) {
  if (!confidence) return "outline";
  return CONFIDENCE_VARIANTS[confidence.toLowerCase()] || "outline";
}

function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return count === 1 ? singular : plural;
}

// ── Detail pop-out ──────────────────────────────────────────────────
//
// One win = one matched PressReleaseMatchAttempt, already carrying its own
// geographies/populations/key stats/org mentions — no cross-win aggregation
// needed here, unlike the QA-focused PressReleaseReviewPanel.

function WinDetail({ win }: { win: PressReleaseWinItem }) {
  const winTitle = cleanText(win.win_title) || win.element_title || elementLabel(win);
  const winDescription = cleanText(win.win_description);
  const rationale = cleanText(win.rationale);
  const scopeTag = cleanText(win.scope_tag);
  const model = cleanText(win.model);

  return (
    <>
      <SheetHeader className="space-y-3 pr-6 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="whitespace-nowrap text-xs font-normal">
            {elementLabel(win)}
          </Badge>
          <ConfidenceBadge confidence={win.confidence} />
        </div>
        <SheetTitle>{winTitle}</SheetTitle>
        <a
          href={win.press_release_url}
          target="_blank"
          rel="noreferrer"
          className="flex items-start gap-1.5 text-sm font-medium hover:underline"
        >
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          {win.press_release_title}
        </a>
        <p className="text-xs text-muted-foreground">{formatDate(win.press_release_published_at)}</p>
      </SheetHeader>

      <Separator className="my-4" />

      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        <dl className="grid grid-cols-[100px_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">Goal</dt>
          <dd>
            {win.goal_number ? `${win.goal_number} · ` : ""}
            {win.goal_title}
          </dd>
          <dt className="text-muted-foreground">Objective</dt>
          <dd>
            {win.objective_number ? `${win.objective_number} · ` : ""}
            {win.objective_title}
          </dd>
          {model ? (
            <>
              <dt className="text-muted-foreground">Model</dt>
              <dd>{model}</dd>
            </>
          ) : null}
          {scopeTag ? (
            <>
              <dt className="text-muted-foreground">Scope</dt>
              <dd>
                <Badge variant="secondary" className="text-xs">
                  {scopeTag}
                </Badge>
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Matched</dt>
          <dd>{win.matched_at ? new Date(win.matched_at).toLocaleDateString() : "Time n/a"}</dd>
        </dl>

        {winDescription ? (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Description
            </h3>
            <p className="text-sm">{winDescription}</p>
          </div>
        ) : null}

        {rationale ? (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Rationale
            </h3>
            <p className="text-sm italic text-muted-foreground">{rationale}</p>
          </div>
        ) : null}

        {win.evidence_snippets.length ? (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Evidence
            </h3>
            <div className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <ul className="list-disc space-y-1 pl-3.5">
                {win.evidence_snippets.map((snippet, idx) => (
                  <li key={idx}>{snippet}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-semibold text-foreground">Geographies:</span>
            {win.geographies.length ? (
              win.geographies.map((geo) => (
                <Badge key={geo.id} variant="outline" className="text-xs">
                  {geo.geography}
                </Badge>
              ))
            ) : (
              <span className="text-muted-foreground">None identified</span>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <ImpactSection icon={Users} title="Populations Served" isEmpty={win.populations.length === 0}>
              <div className="flex flex-wrap gap-1">
                {win.populations.map((pop) => (
                  <Badge key={pop.id} variant="outline" className="text-xs">
                    {pop.population}
                  </Badge>
                ))}
              </div>
            </ImpactSection>

            <ImpactSection
              icon={Building2}
              title="Organizations Mentioned"
              isEmpty={win.organization_mentions.length === 0}
            >
              <ul className="space-y-2 text-sm">
                {win.organization_mentions.map((org) => (
                  <li key={org.id} className="min-w-0 space-y-1">
                    <span className="block break-words">{org.mention_text || org.agency_name}</span>
                    {org.mention_role ? (
                      <Badge
                        variant="secondary"
                        className="inline-block max-w-full whitespace-normal break-words text-xs"
                      >
                        {org.mention_role}
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            </ImpactSection>
          </div>

          <ImpactSection icon={BarChart3} title="Key Stats" isEmpty={win.key_stats.length === 0}>
            <ul className="space-y-1 text-sm">
              {win.key_stats.map((stat) => (
                <li key={stat.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 break-words">{stat.stat}</span>
                  {stat.confidence ? (
                    <Badge
                      variant={statConfidenceVariant(stat.confidence)}
                      className="shrink-0 text-xs capitalize"
                    >
                      {stat.confidence}
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          </ImpactSection>
        </div>
      </div>

      <SheetFooter className="mt-4 border-t pt-4 sm:justify-start">
        <Button asChild className="w-full sm:w-auto">
          <a href={win.press_release_url} target="_blank" rel="noreferrer">
            View Source Press Release
          </a>
        </Button>
      </SheetFooter>
    </>
  );
}

// ── Wins table ───────────────────────────────────────────────────────

export default function WinsPanel({
  agencyName,
  agencyAbbreviation,
  selection,
  className,
}: WinsPanelProps) {
  const requestedSource = useMemo(
    () => (agencyAbbreviation || agencyName || "").trim(),
    [agencyAbbreviation, agencyName]
  );

  const [loading, setLoading] = useState(true);
  const [resolvedSource, setResolvedSource] = useState<string | null>(null);
  const [wins, setWins] = useState<PressReleaseWinItem[]>([]);
  const [noMatchReleaseCount, setNoMatchReleaseCount] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedWin, setSelectedWin] = useState<PressReleaseWinItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Same selection → goal/objective scoping used by PressReleaseReviewPanel
  // today; how a user navigates into the Wins tab is unchanged.
  const selectionFilters = useMemo(() => {
    if (!selection) return { goalId: undefined, objectiveId: undefined };
    if (selection.type === "objective") {
      return { goalId: selection.goal.id, objectiveId: selection.objective.id };
    }
    if ("objective" in selection && selection.objective && selection.goal) {
      return { goalId: selection.goal.id, objectiveId: selection.objective.id };
    }
    if ("goal" in selection && selection.goal) {
      return { goalId: selection.goal.id, objectiveId: undefined };
    }
    return { goalId: undefined, objectiveId: undefined };
  }, [selection]);

  useEffect(() => {
    let cancelled = false;
    if (!requestedSource) return;
    setLoading(true);
    setWins([]);
    setNoMatchReleaseCount(0);

    (async () => {
      try {
        const sourcesData = await getPressReleaseSources();
        if (cancelled) return;

        const nextSource =
          resolveSourceKey(requestedSource, sourcesData) ||
          resolveSourceKey(agencyName || "", sourcesData) ||
          resolveSourceKey(agencyAbbreviation || "", sourcesData);
        setResolvedSource(nextSource);
        if (!nextSource) return;

        const response = await getPressReleaseWins({
          source: nextSource,
          goal_id: selectionFilters.goalId,
          objective_id: selectionFilters.objectiveId,
        });
        if (cancelled) return;
        setWins(response.wins);
        setNoMatchReleaseCount(response.no_match_release_count);
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [requestedSource, agencyName, agencyAbbreviation, selectionFilters.goalId, selectionFilters.objectiveId]);

  const filteredWins = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return wins;
    return wins.filter((win) => {
      const haystack = [
        win.win_title,
        win.win_description,
        win.goal_title,
        win.objective_title,
        win.press_release_title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [wins, query]);

  function openWin(win: PressReleaseWinItem) {
    setSelectedWin(win);
    setSheetOpen(true);
  }

  if (!requestedSource) {
    return (
      <div className={cn("mx-auto max-w-5xl space-y-6 p-6", className)}>
        <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          No agency is selected for wins review.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={cn("flex min-h-[60vh] items-center justify-center", className)}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!resolvedSource) {
    return (
      <div className={cn("mx-auto max-w-5xl space-y-6 p-6", className)}>
        <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          No press release source is available for {requestedSource}.
        </div>
      </div>
    );
  }

  return (
    <div className={cn("mx-auto max-w-6xl space-y-6 p-6", className)}>
      <div className="space-y-2 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold uppercase tracking-tight">
              {resolvedSource || requestedSource || "Agency"}
            </h1>
            <p className="text-sm text-muted-foreground">
              AI-extracted wins, backed by press release evidence.
            </p>
          </div>
          <Badge variant="secondary">
            {wins.length} {pluralize(wins.length, "win")}
          </Badge>
        </div>
      </div>

      <div className="relative max-w-lg">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search wins"
          className="pl-9"
        />
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Win</TableHead>
                <TableHead>Goal / Objective</TableHead>
                <TableHead className="w-[160px]">Confidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredWins.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-6 text-center text-sm text-muted-foreground">
                    {wins.length === 0
                      ? "No wins extracted yet for this scope."
                      : "No wins match this filter."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredWins.map((win) => (
                  <TableRow
                    key={win.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => openWin(win)}
                  >
                    <TableCell className="align-top">
                      <div className="text-sm font-medium">
                        {cleanText(win.win_title) || win.element_title || elementLabel(win)}
                      </div>
                      {cleanText(win.win_description) ? (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {win.win_description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      <div>
                        {win.goal_number ? `${win.goal_number} · ` : ""}
                        {win.goal_title}
                      </div>
                      <div className="mt-0.5">
                        {win.objective_number ? `${win.objective_number} · ` : ""}
                        {win.objective_title}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <ConfidenceBadge confidence={win.confidence} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {noMatchReleaseCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          {noMatchReleaseCount} {pluralize(noMatchReleaseCount, "source")} evaluated that concluded no
          extracted wins.
        </p>
      ) : null}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="flex w-full flex-col sm:max-w-xl">
          {selectedWin ? <WinDetail win={selectedWin} /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
