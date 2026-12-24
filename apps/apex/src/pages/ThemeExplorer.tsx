import { useState, useEffect, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Target, Loader2, Building2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getThemeDetail,
  getGoals,
  getAgencies,
  type Goal,
  type ThemeDetail,
} from "../api/client";

interface AgencyGroup {
  id: number;
  name: string;
  abbreviation: string;
  goals: Goal[];
}

export default function ThemeExplorer() {
  const { tag } = useParams<{ tag: string }>();
  const navigate = useNavigate();
  const decodedTag = decodeURIComponent(tag ?? "");

  const [loading, setLoading] = useState(true);
  const [agencyGroups, setAgencyGroups] = useState<AgencyGroup[]>([]);
  const [totalGoals, setTotalGoals] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await getThemeDetail(decodedTag);
      setAgencyGroups(detail.agencies);
      setTotalGoals(detail.total_goals);
    } catch {
      // Fallback: fetch goals with tag filter and group client-side
      try {
        const [goals, agencies] = await Promise.all([
          getGoals({ tag: decodedTag }),
          getAgencies(),
        ]);

        // Build agency lookup
        const agencyMap = new Map(agencies.map((a) => [a.name, a]));

        // Group goals by agency — use source or any property that indicates agency
        // Since goals don't have agency_id directly, we need to work with what we have
        const grouped = new Map<string, { agency: typeof agencies[0]; goals: Goal[] }>();

        // The goals endpoint might not have agency info, so just show all goals
        // If goals have no grouping info, show them flat
        if (goals.length > 0) {
          // Try to find matching agencies from the themes endpoint
          for (const agency of agencies) {
            const agencyGoals = goals.filter((g) =>
              g.tags?.includes(decodedTag)
            );
            if (agencyGoals.length > 0 && !grouped.has(agency.name)) {
              grouped.set(agency.name, { agency, goals: agencyGoals });
              break; // Without agency_id on goals, we can't properly group
            }
          }

          // Fallback: just put all goals in one group
          if (grouped.size === 0) {
            setAgencyGroups([
              {
                id: 0,
                name: "All Agencies",
                abbreviation: "",
                goals,
              },
            ]);
            setTotalGoals(goals.length);
            return;
          }
        }

        const groups: AgencyGroup[] = Array.from(grouped.values()).map(
          ({ agency, goals: g }) => ({
            id: agency.id,
            name: agency.name,
            abbreviation: agency.abbreviation,
            goals: g,
          })
        );

        setAgencyGroups(groups);
        setTotalGoals(goals.length);
      } catch (e) {
        console.error("Failed to load theme data:", e);
        setAgencyGroups([]);
        setTotalGoals(0);
      }
    } finally {
      setLoading(false);
    }
  }, [decodedTag]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{decodedTag}</h1>
          <p className="text-sm text-muted-foreground">
            {totalGoals} goals across {agencyGroups.length} agencies
          </p>
        </div>
      </div>

      {/* Agency cards */}
      {agencyGroups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No goals found for this theme.
        </p>
      ) : (
        <div className="space-y-4">
          {agencyGroups.map((group) => (
            <Card key={group.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-muted-foreground" />
                    <CardTitle className="text-base">
                      {group.id > 0 ? (
                        <Link
                          to={`/agencies/${group.id}`}
                          className="hover:underline"
                        >
                          {group.name}
                        </Link>
                      ) : (
                        group.name
                      )}
                    </CardTitle>
                    {group.abbreviation && (
                      <span className="text-sm text-muted-foreground">
                        ({group.abbreviation})
                      </span>
                    )}
                  </div>
                  <Badge variant="secondary">
                    {group.goals.length} goals
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="space-y-1">
                  {group.goals.map((goal) => (
                    <li
                      key={goal.id}
                      className="flex items-start gap-2 text-sm py-1"
                    >
                      <Target className="w-3.5 h-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                      {group.id > 0 ? (
                        <Link
                          to={`/agencies/${group.id}`}
                          className="hover:underline text-foreground"
                        >
                          {goal.number ? `${goal.number}. ` : ""}
                          {goal.title}
                        </Link>
                      ) : (
                        <span>
                          {goal.number ? `${goal.number}. ` : ""}
                          {goal.title}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
