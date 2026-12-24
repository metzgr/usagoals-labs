import type { SearchCounts } from "@/api/client";
import { StatTile } from "@/components/plan-dashboard/HeadlineBand";
import { KeywordCoverageRadar } from "@/components/search/KeywordCoverageRadar";

const statDefinitions = {
  agencies: {
    label: "Agencies",
    description: "Agencies represented by matching excerpts.",
  },
  plans: {
    label: "Plans",
    description: "Strategic plans represented by matching excerpts.",
  },
  goals: {
    label: "Goals",
    description: "Goals that match directly or contain a matching descendant.",
  },
  objectives: {
    label: "Objectives",
    description: "Objectives that match directly or contain a matching descendant.",
  },
  measures: {
    label: "Measures",
    description: "Measures represented by matching excerpts.",
  },
} as const;

function SearchStat({
  statKey,
  counts,
  ready,
  className,
}: {
  statKey: keyof typeof statDefinitions;
  counts?: SearchCounts;
  ready: boolean;
  className: string;
}) {
  const definition = statDefinitions[statKey];
  return (
    <StatTile
      label={definition.label}
      value={ready ? (counts?.[statKey] ?? 0).toLocaleString() : "–"}
      description={definition.description}
      showInfo={false}
      className={className}
    />
  );
}

export function SearchAnalytics({
  counts,
  ready,
}: {
  counts?: SearchCounts;
  ready: boolean;
}) {
  return (
    <section className="flex min-h-0 flex-col gap-4 xl:h-full" aria-label="Search analytics">
      <section
        className="grid grid-cols-2 divide-x overflow-hidden rounded-lg border bg-background"
        aria-label="Matching organizations and plans"
      >
        {(["agencies", "plans"] as const).map((key) => (
          <SearchStat
            key={key}
            statKey={key}
            counts={counts}
            ready={ready}
            className="min-h-32 rounded-none border-0 bg-background p-4"
          />
        ))}
      </section>

      <section
        className="grid grid-cols-3 divide-x overflow-hidden rounded-lg border bg-background"
        aria-label="Matching plan structure"
      >
        {(["goals", "objectives", "measures"] as const).map((key) => (
          <SearchStat
            key={key}
            statKey={key}
            counts={counts}
            ready={ready}
            className="min-h-32 rounded-none border-0 bg-background p-3"
          />
        ))}
      </section>

      <KeywordCoverageRadar counts={counts} ready={ready} />
    </section>
  );
}
