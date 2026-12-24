import { useMemo } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  parseStableSearchParam,
  useUrlSearchState,
} from "@/lib/url-search-state";
import type { Measure } from "../api/client";

type SortKey = keyof Pick<
  Measure,
  "name" | "unit" | "baseline_value" | "target_value" | "actual_value" | "trend"
>;

const SORT_KEYS: readonly SortKey[] = [
  "name",
  "unit",
  "baseline_value",
  "target_value",
  "actual_value",
  "trend",
];
const SORT_DIRECTIONS = ["asc", "desc"] as const;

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

interface MeasureTableProps {
  measures: Measure[];
}

export default function MeasureTable({ measures }: MeasureTableProps) {
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const sortKey = parseStableSearchParam(
    searchParams,
    "sort",
    SORT_KEYS,
    "name"
  );
  const sortDirection = parseStableSearchParam(
    searchParams,
    "dir",
    SORT_DIRECTIONS,
    "asc"
  );
  const sortAsc = sortDirection === "asc";

  const sorted = useMemo(() => {
    return [...measures].sort((a, b) => {
      const aVal = a[sortKey] ?? "";
      const bVal = b[sortKey] ?? "";
      const cmp = String(aVal).localeCompare(String(bVal), undefined, {
        numeric: true,
      });
      return sortAsc ? cmp : -cmp;
    });
  }, [measures, sortKey, sortAsc]);

  function handleSort(key: SortKey) {
    const nextDirection = key === sortKey && sortAsc ? "desc" : "asc";
    updateSearchParams({
      sort: key === "name" ? null : key,
      dir: nextDirection === "asc" ? null : nextDirection,
    });
  }

  function SortableHead({ label, field }: { label: string; field: SortKey }) {
    const active = sortKey === field;
    return (
      <TableHead
        className="cursor-pointer select-none hover:text-foreground"
        onClick={() => handleSort(field)}
      >
        <span className="inline-flex items-center gap-1">
          {label}
          {active &&
            (sortAsc ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            ))}
        </span>
      </TableHead>
    );
  }

  if (measures.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground text-sm">
        No measures found.
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortableHead label="Name" field="name" />
          <SortableHead label="Unit" field="unit" />
          <SortableHead label="Baseline" field="baseline_value" />
          <SortableHead label="Target" field="target_value" />
          <SortableHead label="Actual" field="actual_value" />
          <SortableHead label="Trend" field="trend" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((m) => (
          <TableRow key={m.id}>
            <TableCell className="font-medium">{m.name}</TableCell>
            <TableCell className="text-muted-foreground">
              {m.unit ?? "--"}
            </TableCell>
            <TableCell>{m.baseline_value ?? "--"}</TableCell>
            <TableCell>{m.target_value ?? "--"}</TableCell>
            <TableCell>{m.actual_value ?? "--"}</TableCell>
            <TableCell>
              <Badge className={trendBadgeClass(m.trend)}>
                {trendLabel(m.trend)}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
