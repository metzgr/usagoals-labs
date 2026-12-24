import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";

import type { NormalizedMeasure } from "@/lib/measure-analytics";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { MeasureNameButton, SectionHeader, goalLabel, type SelectMeasure } from "./shared";

type SortKey = "name" | "target" | "goal";

interface CommitmentRow {
  entry: NormalizedMeasure;
  baseline?: string;
  target?: string;
  targetNumeric: number | null;
  period?: string;
  goal: string;
  order: number;
}

function rowsFor(entries: NormalizedMeasure[]): CommitmentRow[] {
  return entries.map((entry, order) => {
    const baseline = entry.points.find((point) => point.kind === "baseline");
    const target = [...entry.points].reverse().find((point) => point.kind === "target");
    const shown = target ?? entry.points.find((point) => point.value.numeric !== null);
    return {
      entry,
      baseline: baseline?.value.raw,
      target: shown?.value.raw,
      targetNumeric: shown?.value.numeric ?? null,
      period: shown?.period?.label || baseline?.period?.label,
      goal: goalLabel(entry.goal),
      order,
    };
  });
}

export function CommitmentsTable({
  entries,
  onSelect,
}: {
  entries: NormalizedMeasure[];
  onSelect: SelectMeasure;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("goal");
  const [ascending, setAscending] = useState(true);

  const rows = useMemo(() => {
    const base = rowsFor(entries);
    const sorted = [...base].sort((a, b) => {
      if (sortKey === "name") return a.entry.measure.name.localeCompare(b.entry.measure.name);
      if (sortKey === "target") {
        return (
          (a.targetNumeric ?? Number.POSITIVE_INFINITY) -
          (b.targetNumeric ?? Number.POSITIVE_INFINITY)
        );
      }
      // "goal" keeps the plan's own ordering within and across goals.
      return a.order - b.order;
    });
    return ascending ? sorted : sorted.reverse();
  }, [entries, sortKey, ascending]);

  if (entries.length === 0) return null;

  const sortBy = (key: SortKey) => {
    if (key === sortKey) {
      setAscending((current) => !current);
    } else {
      setSortKey(key);
      setAscending(true);
    }
  };

  const SortableHead = ({
    label,
    sort,
    className,
  }: {
    label: string;
    sort: SortKey;
    className?: string;
  }) => (
    <TableHead className={className}>
      <button
        type="button"
        className={cn(
          "inline-flex items-center gap-1 hover:text-foreground",
          sortKey === sort && "text-foreground"
        )}
        onClick={() => sortBy(sort)}
      >
        {label}
        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
      </button>
    </TableHead>
  );

  return (
    <section aria-label="Target commitments" className="flex flex-col gap-4">
      <SectionHeader
        title="Commitments"
        subtitle={`${entries.length} with a stated target or value`}
      />
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="Measure" sort="name" className="min-w-64" />
              <TableHead className="text-right">Baseline</TableHead>
              <SortableHead label="Target" sort="target" className="text-right [&>button]:justify-end [&>button]:w-full" />
              <TableHead>Period</TableHead>
              <TableHead>Unit</TableHead>
              <SortableHead label="Goal" sort="goal" className="min-w-48" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.entry.measure.id}>
                <TableCell className="font-medium">
                  <MeasureNameButton entry={row.entry} onSelect={onSelect} />
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {row.baseline ?? "—"}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {row.target ?? "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {row.period ?? "—"}
                </TableCell>
                <TableCell className="max-w-40 truncate text-muted-foreground">
                  {row.entry.measure.unit ?? "—"}
                </TableCell>
                <TableCell className="max-w-64 truncate text-muted-foreground">
                  {row.goal}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
