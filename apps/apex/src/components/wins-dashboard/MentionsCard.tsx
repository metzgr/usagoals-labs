import { useMemo, useState } from "react";

import type { PressReleaseWinItem } from "@/api/client";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import { GeographyMap } from "./GeographyMap";
import { PopulationTreemap, type PopulationEntry } from "./PopulationTreemap";
import { resolveGeographyMentions } from "./geo-locate";
import {
  canonicalizeGeography,
  countMentions,
  isExcludedGeography,
} from "./mentions-data";

interface GeoEntry {
  name: string;
  count: number;
}

/** Left rail: every entry with 3+ mentioning wins, bar-scaled. Text
 * mirrors the chart tooltips: medium name, quiet count. */
function GeoBarList({
  entries,
  onSelect,
  filterLabel,
}: {
  entries: GeoEntry[];
  onSelect: (name: string) => void;
  filterLabel: string;
}) {
  const maxCount = entries[0]?.count ?? 1;
  return (
    <div className="relative min-w-0 overflow-hidden rounded-l-lg border-r border-border bg-muted/60 p-4">
      <div className="no-scrollbar max-h-[420px] overflow-y-auto">
        <div className="flex flex-col gap-3 pb-6">
          {entries.map((entry) => (
            <button
              key={entry.name}
              type="button"
              aria-label={`Filter by ${filterLabel} ${entry.name}`}
              className="group w-full min-w-0 text-left focus-visible:outline-none"
              onClick={() => onSelect(entry.name)}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-xs font-medium text-foreground underline-offset-2 group-hover:underline group-focus-visible:underline">
                  {entry.name}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {entry.count.toLocaleString()}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-taupe-300/50">
                <div
                  className="h-full bg-[#c9ae62]"
                  style={{ width: `${Math.max(2, (entry.count / maxCount) * 100)}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>
      {/* Soft fade hinting at more list below; sits inside the border so
          the border stays crisp. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#ece9e9] to-transparent"
      />
    </div>
  );
}

/**
 * Full-width Mentions card: who and where the wins talk about. Both views
 * pair a bar-list rail with an inset chart block — a world map for
 * geographies, a treemap for populations.
 */
export function MentionsCard({
  wins,
  onSelectGeography,
  onSelectPopulation,
  view,
  onViewChange,
}: {
  wins: PressReleaseWinItem[];
  onSelectGeography: (name: string) => void;
  onSelectPopulation: (name: string) => void;
  view?: "geographies" | "populations";
  onViewChange?: (view: "geographies" | "populations") => void;
}) {
  const [localView, setLocalView] = useState<"geographies" | "populations">(
    "geographies"
  );
  const activeView = view ?? localView;
  const setView = (next: "geographies" | "populations") => {
    if (view !== undefined) onViewChange?.(next);
    else setLocalView(next);
  };

  const geoEntries = useMemo<GeoEntry[]>(() => {
    const counts = countMentions(
      wins,
      (win) => (win.geographies ?? []).map((item) => item.geography),
      canonicalizeGeography
    );
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .filter((entry) => !isExcludedGeography(entry.name))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [wins]);

  // Bar list: locations with at least 3 mentioning wins.
  const barEntries = useMemo(
    () => geoEntries.filter((entry) => entry.count >= 3),
    [geoEntries]
  );

  const geoResult = useMemo(
    () =>
      resolveGeographyMentions(
        new Map(geoEntries.map((entry) => [entry.name, entry.count]))
      ),
    [geoEntries]
  );

  const populationEntries = useMemo<PopulationEntry[]>(() => {
    const counts = countMentions(wins, (win) =>
      (win.populations ?? []).map((item) => item.population)
    );
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      // Mirror the geographies rail: three mentioning wins to make the cut.
      .filter((entry) => entry.count >= 3)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [wins]);

  if (wins.length === 0) return null;

  return (
    <article className="relative flex min-w-0 flex-col rounded-lg border">
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        <h3 className="text-[13px] font-cond font-semibold uppercase leading-none tracking-[0.02em] text-muted-foreground">
          Mentions
        </h3>
        <ToggleGroup
          type="single"
          size="sm"
          value={activeView}
          onValueChange={(value) => {
            if (value === "geographies" || value === "populations") setView(value);
          }}
          className="shrink-0"
        >
          <ToggleGroupItem
            value="geographies"
            aria-label="Geographies view"
            className="h-7 px-2.5 text-xs hover:text-foreground"
          >
            Geographies
          </ToggleGroupItem>
          <ToggleGroupItem
            value="populations"
            aria-label="Populations view"
            className="h-7 px-2.5 text-xs hover:text-foreground"
          >
            Populations
          </ToggleGroupItem>
        </ToggleGroup>
      </header>

      <div
        className={cn(
          "grid gap-y-4 px-5 pb-5 pt-3 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:gap-x-0",
          activeView !== "geographies" && "hidden"
        )}
      >
        {barEntries.length > 0 ? (
          <GeoBarList
            entries={barEntries}
            onSelect={onSelectGeography}
            filterLabel="geography"
          />
        ) : (
          <p className="flex min-h-44 items-center justify-center text-xs text-muted-foreground">
            No geographic mentions extracted.
          </p>
        )}
        <div className="min-w-0 rounded-r-lg bg-muted/60 p-5">
          <GeographyMap
            mentions={geoResult.located}
            unmappedNames={geoResult.unmappedNames}
            unmappedMentionCount={geoResult.unmappedMentionCount}
            onSelect={onSelectGeography}
          />
        </div>
      </div>

      <div
        className={cn(
          "grid gap-y-4 px-5 pb-5 pt-3 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:gap-x-0",
          activeView !== "populations" && "hidden"
        )}
      >
        {populationEntries.length > 0 ? (
          <>
            <GeoBarList
              entries={populationEntries}
              onSelect={onSelectPopulation}
              filterLabel="population"
            />
            <div className="min-w-0 rounded-r-lg bg-muted/60 p-5">
              <PopulationTreemap
                entries={populationEntries}
                onSelect={onSelectPopulation}
              />
            </div>
          </>
        ) : (
          <p className="flex min-h-44 items-center justify-center text-xs text-muted-foreground lg:col-span-2">
            No population mentions extracted.
          </p>
        )}
      </div>
    </article>
  );
}
