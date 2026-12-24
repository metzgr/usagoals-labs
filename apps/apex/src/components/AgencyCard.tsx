import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Building2, Target, ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Agency, Goal } from "../api/client";
import { getGoals } from "../api/client";

interface AgencyCardProps {
  agency: Agency;
}

export default function AgencyCard({ agency }: AgencyCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (expanded && goals.length === 0) {
      setLoading(true);
      getGoals({ agency_id: agency.id })
        .then(setGoals)
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [expanded, agency.id, goals.length]);

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-0">
        <div className="flex items-start justify-between p-4">
          <Link
            to={`/agencies/${agency.id}`}
            className="flex items-center gap-3 flex-1 min-w-0"
          >
            <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
              <Building2 className="w-5 h-5 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm">{agency.name}</h3>
              <p className="text-xs text-muted-foreground">
                {agency.agency_code ? `Code ${agency.agency_code}` : agency.abbreviation}
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                {agency.goal_count} goals
              </Badge>
              {agency.document_count !== undefined && (
                <Badge variant="outline" className="text-xs">
                  {agency.document_count} docs
                </Badge>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>

        {expanded && (
          <div className="px-4 pb-4 border-t">
            {loading ? (
              <p className="text-sm text-muted-foreground py-3">
                Loading goals...
              </p>
            ) : goals.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3">
                No goals found.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {goals.map((goal) => (
                  <li
                    key={goal.id}
                    className="flex items-start gap-2 text-sm py-1"
                  >
                    <Target className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <span className="font-medium text-sm">
                        {goal.number ? `${goal.number}. ` : ""}
                        {goal.title}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
