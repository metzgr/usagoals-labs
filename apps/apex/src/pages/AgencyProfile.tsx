import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Loader2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import MeasureTable from "../components/MeasureTable";
import GoalTree from "../components/GoalTree";
import { useCitation } from "@/components/CitationContext";
import {
  collectAllMeasures,
  countRootGoals,
  groupGoalsByDocument,
} from "@/lib/agency-goal-groups";
import {
  parseStableSearchParam,
  useUrlSearchState,
} from "@/lib/url-search-state";
import {
  getAgencyProfile,
  getAgencies,
  getGoals,
  getMeasures,
  getDocuments,
  type Goal,
  type Measure,
  type Document,
} from "../api/client";

function collectObjectives(goals: Goal[]) {
  let count = 0;
  for (const g of goals) {
    count += g.objectives?.length ?? 0;
  }
  return count;
}

function countTrends(measures: Measure[]) {
  let improving = 0, declining = 0, stable = 0, unknown = 0;
  for (const m of measures) {
    const t = (m.trend ?? "").toLowerCase();
    if (t === "improving" || t === "up") improving++;
    else if (t === "declining" || t === "down") declining++;
    else if (t === "stable") stable++;
    else unknown++;
  }
  return { improving, declining, stable, unknown };
}

const AGENCY_PROFILE_VIEWS = ["goals", "measures", "documents"] as const;
type AgencyProfileView = (typeof AGENCY_PROFILE_VIEWS)[number];

// ── Main Component ──

export default function AgencyProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const { showCitation } = useCitation();
  const agencyId = Number(id);
  const activeView = parseStableSearchParam(
    searchParams,
    "view",
    AGENCY_PROFILE_VIEWS,
    "goals"
  );

  const [loading, setLoading] = useState(true);
  const [agencyName, setAgencyName] = useState("");
  const [abbreviation, setAbbreviation] = useState("");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [stats, setStats] = useState({
    goal_count: 0, objective_count: 0, measure_count: 0,
    document_count: 0, improving: 0, declining: 0, stable: 0, unknown: 0,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const profile = await getAgencyProfile(agencyId);
      setAgencyName(profile.name);
      setAbbreviation(profile.abbreviation);
      setGoals(profile.goals);
      setDocuments(profile.documents);
      setThemes(profile.themes);
      const m = collectAllMeasures(profile.goals);
      setMeasures(m);
      setStats({
        goal_count: profile.goal_count,
        objective_count: profile.objective_count,
        measure_count: profile.measure_count,
        document_count: profile.document_count,
        improving: profile.measures_improving,
        declining: profile.measures_declining,
        stable: profile.measures_stable,
        unknown: profile.measures_unknown,
      });
    } catch {
      try {
        const [agencies, goalsData, measuresData, docsData] = await Promise.all([
          getAgencies(), getGoals({ agency_id: agencyId }),
          getMeasures({ agency_id: agencyId }).catch(() => []),
          getDocuments().catch(() => []),
        ]);
        const agency = agencies.find((a) => a.id === agencyId);
        setAgencyName(agency?.name ?? `Agency ${agencyId}`);
        setAbbreviation(agency?.abbreviation ?? "");
        setGoals(goalsData);
        const m = measuresData.length > 0 ? measuresData : collectAllMeasures(goalsData);
        setMeasures(m);
        const agencyDocs = docsData.filter(
          (d) => d.agency_name === agency?.name || d.agency_abbreviation === agency?.abbreviation
        );
        setDocuments(agencyDocs);
        const tagSet = new Set<string>();
        for (const g of goalsData) for (const t of g.tags ?? []) tagSet.add(t);
        setThemes(Array.from(tagSet));
        const trends = countTrends(m);
        setStats({
          goal_count: countRootGoals(goalsData), objective_count: collectObjectives(goalsData),
          measure_count: m.length, document_count: agencyDocs.length, ...trends,
        });
      } catch (e) {
        console.error("Failed to load agency data:", e);
      }
    } finally {
      setLoading(false);
    }
  }, [agencyId]);

  useEffect(() => { loadData(); }, [loadData]);

  const docGroups = groupGoalsByDocument(goals, documents);

  function handleCite(goal: Goal) {
    const doc = goal.document_id ? documents.find((d) => d.id === goal.document_id) : undefined;
    if (!goal.document_id) return;
    showCitation({
      documentId: goal.document_id,
      page: goal.source_page ?? undefined,
      highlightText: goal.title,
      documentTitle: doc?.title ?? agencyName,
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{agencyName}</h1>
          {abbreviation && <p className="text-sm text-muted-foreground">{abbreviation}</p>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4 text-center">
          <p className="text-2xl font-bold">{stats.goal_count}</p>
          <p className="text-xs text-muted-foreground">Goals</p>
        </CardContent></Card>
        <Card><CardContent className="p-4 text-center">
          <p className="text-2xl font-bold">{stats.objective_count}</p>
          <p className="text-xs text-muted-foreground">Objectives</p>
        </CardContent></Card>
        <Card><CardContent className="p-4 text-center">
          <p className="text-2xl font-bold">{stats.measure_count}</p>
          <p className="text-xs text-muted-foreground">Measures</p>
        </CardContent></Card>
      </div>

      {/* Tabs */}
      <Tabs
        value={activeView}
        onValueChange={(nextView) => {
          if (!AGENCY_PROFILE_VIEWS.includes(nextView as AgencyProfileView)) return;
          updateSearchParams({ view: nextView === "goals" ? null : nextView });
        }}
      >
        <TabsList>
          <TabsTrigger value="goals">Goals</TabsTrigger>
          <TabsTrigger value="measures">Measures</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
        </TabsList>

        {/* Goals Tab — grouped by document */}
        <TabsContent value="goals" className="space-y-4">
          {docGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No goals found.</p>
          ) : (
            docGroups.map((group) => (
              <Card key={group.docId ?? "unlinked"}>
                <div className="px-4 py-3 border-b bg-muted/30 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-muted-foreground" />
                  <h3 className="font-medium text-sm flex-1 min-w-0 truncate">{group.docTitle}</h3>
                  {group.fiscalYear && (
                    <Badge variant="outline" className="text-xs">{group.fiscalYear}</Badge>
                  )}
                  <Badge variant="secondary" className="text-xs">
                    {group.rootGoalCount} goals
                  </Badge>
                </div>
                <div className="p-3">
                  <GoalTree
                    goals={group.goals}
                    hierarchy={group.hierarchy}
                    onShowSource={handleCite}
                  />
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Measures Tab */}
        <TabsContent value="measures">
          <MeasureTable measures={measures} />
        </TabsContent>

        {/* Documents Tab */}
        <TabsContent value="documents">
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No documents found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Fiscal Year</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="font-medium">{doc.title}</TableCell>
                    <TableCell>{doc.document_type}</TableCell>
                    <TableCell>{doc.fiscal_year}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
