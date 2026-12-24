import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";

import type { Goal, PressReleaseWinItem } from "@/api/client";
import { cleanGoalNumber } from "@/lib/goal-labels";
import { GoalSection } from "@/components/plan-dashboard/shared";
import { MeasureFolder } from "@/components/plan-dashboard/TrajectoriesSection";
import { Switch } from "@/components/ui/switch";

import { WinDetailSheet } from "./WinDetailSheet";
import { dedupeWinsForConsolidatedList } from "./wins-deduplication";

const WIN_GRID = "sm:[grid-template-columns:minmax(0,1fr)_7rem_11rem]";

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "press release";
  }
}

/** The list view's table grammar applied to wins: Win / Date / Source. */
function WinsTable({
  wins,
  onSelect,
}: {
  wins: PressReleaseWinItem[];
  onSelect: (win: PressReleaseWinItem) => void;
}) {
  return (
    <div className="min-w-0 rounded-md bg-muted/60">
      <div className={`hidden gap-x-6 px-5 pb-1.5 pt-2 sm:grid ${WIN_GRID}`}>
        {["Win", "Date", "Source"].map((label) => (
          <span key={label} className="text-[13px] font-medium leading-5 text-foreground">
            {label}
          </span>
        ))}
      </div>
      <div className="divide-y divide-border/60 border-t border-taupe-400/60">
        {wins.map((win) => (
          <div
            key={win.id}
            className={`grid items-center gap-x-6 gap-y-1 px-5 py-2 ${WIN_GRID}`}
          >
            <button
              type="button"
              className="min-w-0 text-left text-[13px] font-normal leading-5 text-foreground underline-offset-4 hover:underline"
              onClick={() => onSelect(win)}
            >
              {win.win_title || win.press_release_title}
            </button>
            <span className="text-xs text-foreground/70">
              {formatDate(win.press_release_published_at)}
            </span>
            <a
              href={win.press_release_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              <span className="truncate">{sourceHost(win.press_release_url)}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ObjectiveBucket {
  key: string;
  title: string;
  wins: PressReleaseWinItem[];
}

interface GoalGroup {
  key: string;
  number?: string | null;
  title: string;
  buckets: ObjectiveBucket[];
}

/**
 * The measures tab's presentation applied to wins: goal headings anchor the
 * page, one folder per objective, and each folder holds a Win/Date/Source
 * table linking out to the press release.
 */
export function WinsByGoal({
  wins,
  detailWins,
  selectedWinId,
  onSelectedWinIdChange,
}: {
  wins: PressReleaseWinItem[];
  /** Complete fetched set used to resolve shared detail links independently
   * of the current filters and deduplicated list. */
  detailWins?: PressReleaseWinItem[];
  selectedWinId?: number | null;
  onSelectedWinIdChange?: (winId: number | null) => void;
}) {
  const [byGoal, setByGoal] = useState(true);
  const [localDetail, setLocalDetail] = useState<PressReleaseWinItem | null>(null);
  const selectionControlled = selectedWinId !== undefined;
  const detailCandidates = detailWins ?? wins;
  const detail = selectionControlled
    ? detailCandidates.find((win) => win.id === selectedWinId) ?? null
    : localDetail;
  const setDetail = (win: PressReleaseWinItem | null) => {
    if (selectionControlled) onSelectedWinIdChange?.(win?.id ?? null);
    else setLocalDetail(win);
  };
  useEffect(() => {
    if (selectionControlled && selectedWinId != null && !detail) {
      onSelectedWinIdChange?.(null);
    }
  }, [detail, onSelectedWinIdChange, selectedWinId, selectionControlled]);

  const publishedAt = useMemo(() => {
    let latest: { value: string; time: number } | null = null;
    for (const win of detailCandidates) {
      const value = win.press_release_published_at;
      if (!value) continue;
      const time = new Date(value).getTime();
      if (!Number.isNaN(time) && (!latest || time > latest.time)) {
        latest = { value, time };
      }
    }
    return latest?.value ?? null;
  }, [detailCandidates]);

  const consolidatedWins = useMemo(
    () =>
      dedupeWinsForConsolidatedList(wins).sort((a, b) => {
        const byDate = (b.press_release_published_at ?? "").localeCompare(
          a.press_release_published_at ?? ""
        );
        if (byDate !== 0) return byDate;
        return (a.win_title || a.press_release_title).localeCompare(
          b.win_title || b.press_release_title
        );
      }),
    [wins]
  );

  const groups = useMemo<GoalGroup[]>(() => {
    const byGoal = new Map<string, GoalGroup & { bucketIndex: Map<string, ObjectiveBucket> }>();
    for (const win of wins) {
      const goalKey = String(win.goal_id);
      let group = byGoal.get(goalKey);
      if (!group) {
        group = {
          key: goalKey,
          number: win.goal_number,
          title: win.goal_title,
          buckets: [],
          bucketIndex: new Map(),
        };
        byGoal.set(goalKey, group);
      }
      const bucketKey = String(win.objective_id);
      let bucket = group.bucketIndex.get(bucketKey);
      if (!bucket) {
        bucket = {
          key: bucketKey,
          title: [win.objective_number, win.objective_title].filter(Boolean).join(" "),
          wins: [],
        };
        group.bucketIndex.set(bucketKey, bucket);
        group.buckets.push(bucket);
      }
      bucket.wins.push(win);
    }
    const sorted = [...byGoal.values()].sort((a, b) =>
      (cleanGoalNumber(a.number ?? "") || a.title).localeCompare(
        cleanGoalNumber(b.number ?? "") || b.title,
        undefined,
        { numeric: true }
      )
    );
    for (const group of sorted) {
      group.buckets.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { numeric: true })
      );
      for (const bucket of group.buckets) {
        bucket.wins.sort((a, b) =>
          (b.press_release_published_at ?? "").localeCompare(
            a.press_release_published_at ?? ""
          )
        );
      }
    }
    return sorted;
  }, [wins]);

  if (wins.length === 0) {
    return detail ? (
      <WinDetailSheet
        win={detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      />
    ) : null;
  }

  return (
    <section
      aria-label={byGoal ? "Wins by goal" : "Consolidated wins"}
      className="flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {publishedAt ? (
          <p className="text-xs font-normal text-muted-foreground">
            As of{" "}
            {new Date(publishedAt).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        ) : (
          <span />
        )}
        <label
          htmlFor="wins-by-goal"
          className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-foreground"
        >
          <span>By goal</span>
          <Switch
            id="wins-by-goal"
            size="sm"
            checked={byGoal}
            onCheckedChange={setByGoal}
            aria-label="By goal"
          />
        </label>
      </header>
      {byGoal ? (
        groups.map((group, groupIndex) => (
          <GoalSection
            key={group.key}
            goal={
              {
                number: group.number ?? undefined,
                title: group.title,
              } as Goal
            }
          >
            {group.buckets.map((bucket, bucketIndex) => (
              <MeasureFolder
                key={bucket.key}
                alwaysOutlined={
                  (groupIndex === 0 && bucketIndex === 0) ||
                  (groupIndex === groups.length - 1 &&
                    bucketIndex === group.buckets.length - 1)
                }
                label={
                  <span className="-mb-[2px] truncate font-cond text-xs font-semibold uppercase leading-none tracking-[0.02em] text-muted-foreground">
                    {bucket.title}
                  </span>
                }
              >
                <WinsTable wins={bucket.wins} onSelect={setDetail} />
              </MeasureFolder>
            ))}
          </GoalSection>
        ))
      ) : (
        <div className="border-t-[3px] border-foreground pt-[18px]">
          <div className="px-[15px]">
            <WinsTable wins={consolidatedWins} onSelect={setDetail} />
          </div>
        </div>
      )}
      <WinDetailSheet
        win={detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      />
    </section>
  );
}
