import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Menu } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import {
  searchCatalog,
  type SearchCatalogCounts,
  type SearchCatalogGroup,
  type SearchCatalogGroupType,
} from "@/api/client";
import { AgencyBubbleSidebar } from "@/components/explore/AgencyBubbleSidebar";
import { ExploreDetailSheet } from "@/components/explore/ExploreDetailSheet";
import { StatFilterButton } from "@/components/explore/StatFilterButton";
import {
  FilterCombobox,
  type FilterComboOption,
} from "@/components/plan-dashboard/FilterCombobox";
import {
  catalogGroupKey,
  SearchCatalog,
} from "@/components/search/SearchCatalog";
import { useCorpusCatalogSearch } from "@/components/search/use-corpus-catalog-search";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchInput } from "@/components/ui/search-input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  A11_PART_6_FILTER_PLACEHOLDER,
  A11_PART_6_TERM_OPTIONS,
  parseA11Part6Term,
  type A11Part6Term,
} from "@/lib/a11-goal-terms";
import {
  buildUrlDetailEntryState,
  isUrlDetailEntryState,
  parseSearchScalar,
  parseStableSearchParam,
  useUrlSearchState,
} from "@/lib/url-search-state";

export type CatalogTab =
  | "everything"
  | "plans"
  | "goals"
  | "objectives"
  | "measures"
  | "questions";

export const CATALOG_TABS: Array<{
  value: CatalogTab;
  label: string;
  groupKind?: SearchCatalogGroupType;
}> = [
  { value: "plans", label: "Plans", groupKind: "plan" },
  { value: "goals", label: "Goals", groupKind: "goal" },
  { value: "objectives", label: "Objectives", groupKind: "objective" },
  { value: "measures", label: "Measures", groupKind: "measure" },
  { value: "questions", label: "Questions", groupKind: "question" },
];

export function tabGroupKind(tab: CatalogTab): SearchCatalogGroupType | undefined {
  return CATALOG_TABS.find((candidate) => candidate.value === tab)?.groupKind;
}

export function tabCount(counts: SearchCatalogCounts, tab: CatalogTab): number {
  if (tab === "everything") {
    return (
      counts.plans +
      counts.goals +
      counts.objectives +
      counts.measures +
      counts.questions
    );
  }
  return counts[tab];
}

export function formatCatalogCount(count: number): string {
  return count.toLocaleString("en-US");
}

const CATALOG_TAB_VALUES: readonly CatalogTab[] = CATALOG_TABS.map(
  (tab) => tab.value
);

export interface ExploreUrlState {
  query: string;
  activeTab: CatalogTab;
  agencyId?: number;
  a11Term?: A11Part6Term;
  /** The catalog search hook uses a zero-based page index. */
  page: number;
  detailKey: string;
}

function parsePositiveInteger(value: string | null): number | undefined {
  if (!value || !/^[1-9]\d*$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

/** Parse the public Explore controls from their canonical URL representation. */
export function exploreUrlState(searchParams: URLSearchParams): ExploreUrlState {
  const oneBasedPage = parsePositiveInteger(searchParams.get("page")) ?? 1;
  return {
    query: parseSearchScalar(searchParams, "q"),
    activeTab: parseStableSearchParam(
      searchParams,
      "type",
      CATALOG_TAB_VALUES,
      "everything"
    ),
    agencyId: parsePositiveInteger(searchParams.get("agency")),
    a11Term: parseA11Part6Term(searchParams.get("a11")),
    page: oneBasedPage - 1,
    detailKey: parseSearchScalar(searchParams, "detail"),
  };
}

export function resolveExploreDetailGroup(
  groups: SearchCatalogGroup[],
  detailKey: string
): SearchCatalogGroup | null {
  if (!detailKey) return null;
  return groups.find((group) => catalogGroupKey(group) === detailKey) ?? null;
}

interface ExploreAgencyOptionSource {
  id: number;
  name: string;
  isCfoActAgency: boolean;
}

interface ExploreAgencyCatalog {
  scopeKey: string;
  agencies: ExploreAgencyOptionSource[];
  resolved: boolean;
}

export function buildAgencyFilterOptions(
  agencies: ExploreAgencyOptionSource[]
): FilterComboOption[] {
  return [...agencies]
    .sort(
      (left, right) =>
        Number(right.isCfoActAgency) - Number(left.isCfoActAgency) ||
        left.name.localeCompare(right.name)
    )
    .map((agency) => ({
      key: String(agency.id),
      label: agency.name,
      group: agency.isCfoActAgency ? "CFO Act" : "Non-CFO Act",
    }));
}

export default function Explore() {
  const location = useLocation();
  const navigate = useNavigate();
  const { searchParams, updateSearchParams } = useUrlSearchState();
  const { query, activeTab, agencyId, a11Term, page, detailKey } =
    exploreUrlState(searchParams);
  const agencyScopeKey = a11Term ?? "";
  const [agencyCatalog, setAgencyCatalog] = useState<ExploreAgencyCatalog | null>(null);
  const agencies =
    agencyCatalog?.scopeKey === agencyScopeKey ? agencyCatalog.agencies : [];
  const [view, setView] = useState<"list" | "cards">("cards");
  const groupKind = tabGroupKind(activeTab);
  const searchState = useCorpusCatalogSearch(
    query,
    { a11Term, agencyId, groupKind },
    page,
  );
  const criteriaKey = [
    searchState.normalizedQuery,
    a11Term ?? "",
    agencyId ?? "",
    groupKind ?? "everything",
  ].join("|");
  const [resolvedCriteriaKey, setResolvedCriteriaKey] = useState(criteriaKey);
  useEffect(() => {
    if (searchState.response) setResolvedCriteriaKey(criteriaKey);
  }, [criteriaKey, searchState.response]);
  const totalPages = Math.max(
    1,
    Math.ceil((searchState.response?.total_groups ?? 0) / searchState.pageSize)
  );

  // The hook nulls its response on every param change; hold the last seen
  // counts so the stat tiles don't flash empty while a filter click reloads.
  const countsRef = useRef<SearchCatalogCounts | null>(null);
  if (searchState.response) countsRef.current = searchState.response.counts;
  const counts = searchState.response?.counts ?? countsRef.current;

  // Offer only agencies that actually have catalog content: derived from the
  // plan cards in browse mode rather than the full agency directory.
  useEffect(() => {
    let active = true;
    searchCatalog(undefined, {
      a11_term: a11Term,
      group_kind: "plan",
      group_limit: 100,
    })
      .then((response) => {
        if (!active) return;
        const nextAgencies = response.agencies.map((agency) => ({
          id: agency.agency_id,
          name: agency.agency_name || agency.agency_abbreviation || "",
          isCfoActAgency: agency.is_cfo_act_agency,
        }));
        setAgencyCatalog({
          scopeKey: agencyScopeKey,
          agencies: nextAgencies,
          resolved: true,
        });
      })
      .catch(() => {
        if (active) {
          setAgencyCatalog({
            scopeKey: agencyScopeKey,
            agencies: [],
            resolved: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [a11Term, agencyScopeKey]);

  useEffect(() => {
    if (
      agencyId === undefined ||
      agencyCatalog?.scopeKey !== agencyScopeKey ||
      !agencyCatalog.resolved
    ) {
      return;
    }
    if (agencyCatalog.agencies.some((agency) => agency.id === agencyId)) return;
    updateSearchParams(
      { agency: null, page: null, detail: null },
      { replace: true }
    );
  }, [agencyCatalog, agencyId, agencyScopeKey, updateSearchParams]);

  const agencyOptions = useMemo<FilterComboOption[]>(
    () => buildAgencyFilterOptions(agencies),
    [agencies]
  );
  const selectedAgency = useMemo(
    () => agencyOptions.find((option) => Number(option.key) === agencyId) ?? null,
    [agencyId, agencyOptions]
  );
  const selectedA11Term =
    A11_PART_6_TERM_OPTIONS.find((option) => option.key === a11Term) ?? null;
  const resultCount = searchState.response?.total_groups;
  const detailGroup = useMemo(
    () => resolveExploreDetailGroup(searchState.groups, detailKey),
    [detailKey, searchState.groups]
  );
  useEffect(() => {
    if (!searchState.response) return;
    if (page >= totalPages) {
      const lastPage = totalPages - 1;
      updateSearchParams(
        {
          page: lastPage === 0 ? null : lastPage + 1,
          detail: null,
        },
        { replace: true }
      );
      return;
    }
    if (detailKey && !detailGroup) {
      updateSearchParams({ detail: null }, { replace: true });
    }
  }, [
    detailGroup,
    detailKey,
    page,
    searchState.response,
    totalPages,
    updateSearchParams,
  ]);

  return (
    <div className="grid min-h-screen grid-cols-1 bg-background xl:grid-cols-[minmax(0,1fr)_minmax(360px,520px)]">
      <main className="flex min-w-0 flex-col">
        <div className="border-b bg-background pb-4 pt-4">
          <div className="flex flex-col items-stretch gap-3 px-6 sm:flex-row sm:items-center sm:px-10">
            <div className="flex min-w-0 flex-1 gap-3">
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="-ml-[10px] -mr-[10px] shrink-0 hover:bg-transparent [&_svg]:size-5"
                    aria-label="Open navigation menu"
                  >
                    <Menu data-icon aria-hidden="true" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="flex w-2/3 flex-col p-0 sm:max-w-xs">
                  <SheetHeader className="sr-only">
                    <SheetTitle>USA Goals navigation</SheetTitle>
                    <SheetDescription className="sr-only">
                      Main navigation
                    </SheetDescription>
                  </SheetHeader>
                  <nav aria-label="Main navigation" className="flex flex-col pt-16">
                    <SheetClose asChild>
                      <Link
                        to="/"
                        className="border-b px-6 py-4 font-cond text-lg font-semibold leading-none transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        Home
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        to="/explore"
                        aria-current="page"
                        className="border-b px-6 py-4 font-cond text-lg font-semibold leading-none transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        Explore
                      </Link>
                    </SheetClose>
                    <span
                      aria-disabled="true"
                      className="cursor-default border-b px-6 py-4 font-cond text-lg font-semibold leading-none text-muted-foreground/50"
                    >
                      Analyze
                    </span>
                    <span
                      aria-disabled="true"
                      className="cursor-default border-b px-6 py-4 font-cond text-lg font-semibold leading-none text-muted-foreground/50"
                    >
                      Mobilize
                    </span>
                  </nav>
                </SheetContent>
              </Sheet>
              <SearchInput
                className="min-w-0 flex-1"
                value={query}
                onValueChange={(value) => {
                  updateSearchParams(
                    { q: value, page: null, detail: null },
                    { replace: true }
                  );
                }}
                placeholder="Search the Great Experiment at work"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" className="w-full shrink-0 gap-2 sm:w-auto">
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {/* Placeholder formats — export wiring comes later. */}
                <DropdownMenuItem>PPTX</DropdownMenuItem>
                <DropdownMenuItem>DOCX</DropdownMenuItem>
                <DropdownMenuItem>Excel</DropdownMenuItem>
                <DropdownMenuItem>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 px-6 sm:px-10">
            <FilterCombobox
              placeholder="Filter by agency"
              searchPlaceholder="Search agencies…"
              triggerClassName="w-full sm:w-96"
              options={agencyOptions}
              value={selectedAgency}
              onChange={(key) => {
                updateSearchParams({
                  agency: key ? Number(key) : null,
                  page: null,
                  detail: null,
                });
              }}
            />
            <FilterCombobox
              placeholder={A11_PART_6_FILTER_PLACEHOLDER}
              searchPlaceholder="Search terms…"
              triggerClassName="w-full sm:w-80"
              options={A11_PART_6_TERM_OPTIONS}
              value={selectedA11Term}
              onChange={(key) => {
                updateSearchParams({
                  a11: parseA11Part6Term(key),
                  page: null,
                  detail: null,
                });
              }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-6 px-6 py-6 sm:px-10">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CATALOG_TABS.map((tab) => (
              <StatFilterButton
                key={tab.value}
                label={tab.label}
                value={counts ? formatCatalogCount(tabCount(counts, tab.value)) : "—"}
                active={activeTab === tab.value}
                onClick={() => {
                  updateSearchParams({
                    type: activeTab === tab.value ? null : tab.value,
                    page: null,
                    detail: null,
                  });
                }}
              />
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className="text-xs font-normal text-muted-foreground">
                {resultCount !== undefined ? formatCatalogCount(resultCount) : "…"} results
              </span>
              <ToggleGroup
                type="single"
                size="sm"
                value={view}
                onValueChange={(next) => {
                  // List view isn't built yet — the toggle hovers but only
                  // Cards activates.
                  if (next === "cards") setView(next);
                }}
                className="shrink-0"
              >
                <ToggleGroupItem value="list" aria-label="List" className="h-7 px-2.5 text-xs hover:text-foreground">
                  List
                </ToggleGroupItem>
                <ToggleGroupItem value="cards" aria-label="Cards" className="h-7 px-2.5 text-xs hover:text-foreground">
                  Cards
                </ToggleGroupItem>
              </ToggleGroup>
            </header>
            <div className="border-t-[3px] border-foreground" />
          </div>

          <SearchCatalog
            a11Term={a11Term}
            query={searchState.normalizedQuery}
            groups={searchState.groups}
            totalExcerpts={searchState.response?.total_excerpts}
            totalGroups={searchState.response?.total_groups}
            ready={searchState.ready}
            loading={searchState.loading}
            error={searchState.error}
            page={page}
            totalPages={totalPages}
            onPreviousPage={() => {
              const nextPage = Math.max(0, page - 1);
              updateSearchParams({
                page: nextPage === 0 ? null : nextPage + 1,
                detail: null,
              });
            }}
            onNextPage={() => {
              const nextPage = Math.min(totalPages - 1, page + 1);
              updateSearchParams({
                page: nextPage === 0 ? null : nextPage + 1,
                detail: null,
              });
            }}
            layout={view === "list" ? "list" : "grid"}
            showSummary={false}
            onOpenDetail={(group) => {
              const nextDetail = catalogGroupKey(group);
              updateSearchParams(
                { detail: nextDetail },
                {
                  state: buildUrlDetailEntryState(
                    location.state,
                    "detail",
                    nextDetail
                  ),
                }
              );
            }}
          />
        </div>

        <ExploreDetailSheet
          group={detailGroup}
          onOpenChange={(open) => {
            if (open || !detailKey) return;
            if (isUrlDetailEntryState(location.state, "detail", detailKey)) {
              navigate(-1);
            } else {
              updateSearchParams({ detail: null }, { replace: true });
            }
          }}
        />
      </main>

      <AgencyBubbleSidebar
        agencies={searchState.response?.agencies}
        loading={searchState.loading}
        animationKey={resolvedCriteriaKey}
        activeCategory={groupKind}
        onSelectAgency={(nextAgencyId) => {
          updateSearchParams({
            agency: agencyId === nextAgencyId ? null : nextAgencyId,
            page: null,
            detail: null,
          });
        }}
      />
    </div>
  );
}
