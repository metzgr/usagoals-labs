import axios from "axios";

import { loginPath } from "@/auth/navigation";
import type {
  ApiResponseContract,
  ApiSuccessResponse,
} from "@/api/contract";
import type {
  AgencyResponse as OpenApiAgencyResponse,
  DocumentResponse as OpenApiDocumentResponse,
  GoalResponse as OpenApiGoalResponse,
  ObjectiveResponse as OpenApiObjectiveResponse,
  StrategicPlanElementResponse as OpenApiStrategicPlanElementResponse,
} from "@/api/generated/openapi";
import type { A11Part6Term } from "@/lib/a11-goal-terms";
import {
  API_TIMEOUT_MS,
  installApiResilience,
} from "@/api/request-resilience";

const api = axios.create({
  baseURL: "/api",
  timeout: API_TIMEOUT_MS,
  withCredentials: true,
});

installApiResilience(api, {
  onUnauthorized() {
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.replace(loginPath(window.location));
    }
  },
});

export type AuthenticationStatus = {
  authenticated: boolean;
  authentication_enabled: boolean;
  displayName?: string;
  initials?: string;
  team?: {
    role: "team_admin";
    organization: string;
    name: string;
  };
};

export async function getAuthenticationStatus(): Promise<AuthenticationStatus> {
  const response = await api.get<AuthenticationStatus>("/auth/me");
  return response.data;
}

export async function logout(): Promise<void> {
  await api.post<void>("/auth/logout");
}

export async function signInWithPassword(email: string, password: string, remember: boolean): Promise<void> {
  await api.post("/auth/password", { email, password, remember });
}

export async function signInWithDummyAccount(): Promise<void> {
  await api.post("/auth/demo", {});
}

export async function requestSignInCode(email: string, create: boolean): Promise<void> {
  await api.post("/auth/code", { email, create });
}

export async function verifySignInCode(email: string, token: string, password: string): Promise<void> {
  await api.post("/auth/verify", { email, token, password });
}

// ── Types ──────────────────────────────────────────────────────────

export type FullExtractionStatus = "pending" | "running" | "needs_review" | "accepted";
export type FullExtractionStage = "recon" | "spine" | "extract" | "audit" | "ui" | "accept";

export interface Document {
  id: number;
  title: string;
  original_title?: string;
  standardized_title?: string;
  agency_id?: number;
  agency_name: string;
  agency_abbreviation: string;
  agency_code?: string;
  agency_parent_id?: number;
  agency_parent_name?: string;
  agency_parent_abbreviation?: string;
  agency_parent_code?: string;
  agency_is_cfo_act_agency?: boolean;
  goal_count?: number;
  objective_count?: number;
  measure_count?: number;
  document_type: string;
  plan_type?: string;
  fiscal_year: number | string;
  fiscal_period_start?: string;
  fiscal_period_end?: string;
  publication_year?: number;
  administration?: string;
  administration_confidence?: string;
  mission?: string;
  mission_description?: string;
  mission_page?: number;
  vision?: string;
  vision_description?: string;
  vision_page?: number;
  values?: string[];
  values_pages?: number[];
  qa_status?: string;
  qa_confidence?: string;
  qa_model?: string;
  qa_checked_at?: string;
  qa_findings?: QaFinding[];
  full_extraction_status?: FullExtractionStatus;
  full_extraction_stage?: FullExtractionStage;
  full_extraction_run_id?: string;
  full_extraction_version?: string;
  full_extraction_started_at?: string;
  full_extraction_updated_at?: string;
  full_extraction_completed_at?: string;
  status: string;
  file_path: string;
  pdf_url?: string;
  created_at?: string;
  ingested_at?: string;
}

export interface Agency {
  id: number;
  name: string;
  abbreviation: string;
  agency_code?: string;
  is_cfo_act_agency?: boolean;
  goal_count: number;
  document_count?: number;
}

export interface Measure {
  id: number;
  goal_id?: number;
  objective_id?: number;
  strategic_plan_element_id?: number;
  /** Source-published measure number, e.g. "1.3.1.1". */
  number?: string;
  name: string;
  description?: string;
  unit?: string;
  keyness?: string;
  indicator_type?: string;
  agency_label?: string;
  baseline_value?: string;
  baseline_year?: string;
  target_value?: string;
  target_year?: string;
  actual_value?: string;
  actual_year?: string;
  trend?: string;
  data_source?: string;
  historical_trends?: string;
  target_setting_method?: string;
  rationale?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  source?: string;
  measurement_instances?: MeasurementInstance[];
  fiscal_year?: number | string;
  agency_name?: string;
  /** Catalog context from /api/measures. */
  document_id?: number;
  agency_id?: number;
  agency_abbreviation?: string;
  document_title?: string;
  goal_number?: string;
  goal_title?: string;
  objective_number?: string;
  objective_title?: string;
  element_title?: string;
  element_type?: string;
  element_agency_label?: string;
}

export interface MeasurementInstance {
  id: number;
  performance_indicator_id: number;
  start_date?: string;
  end_date?: string;
  baseline_value?: string;
  baseline_year?: string;
  target_value?: string;
  target_year?: string;
  actual_value?: string;
  actual_year?: string;
  /** "program_year" | "fiscal_year" | "calendar_year" — PY vs FY distinction. */
  period_type?: string;
  /** The plan's own word for this instance ("Baseline"). */
  agency_label?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  source?: string;
}

export interface StakeholderMention {
  id: number;
  agency_id: number;
  mention_text: string;
  evidence_text?: string;
  source_page?: number;
  mention_role?: string;
  relationship_summary?: string;
  match_method?: string;
  confidence?: string;
  agency_name?: string;
  agency_abbreviation?: string;
}

export interface Stakeholder {
  id: number;
  name: string;
  abbreviation?: string;
  description?: string;
  agency_id?: number;
  agency_name?: string;
  parent_stakeholder_id?: number;
  parent_name?: string;
  children?: { id: number; name: string; abbreviation?: string }[];
  stakeholder_type?: string;
  inferred_fields?: string;
  source?: string;
}

export interface PlanElementStakeholderRelation {
  id: number;
  strategic_plan_element_id?: number;
  document_id: number;
  goal_id?: number;
  objective_id?: number;
  stakeholder_id: number;
  role?: string;
  agency_label?: string;
  mention_text?: string;
  evidence_text?: string;
  contribution?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  source?: string;
  stakeholder?: Stakeholder;
}

export interface StrategicPlanElement {
  id: number;
  document_id: number;
  goal_id?: number;
  objective_id?: number;
  parent_element_id?: number;
  element_type: string;
  agency_label?: string;
  category?: string;
  /** Pinned to the plan's front page (one pinned item per document). */
  pinned?: boolean;
  number?: string;
  title?: string;
  description?: string;
  description_source_page?: number;
  description_source_text?: string;
  description_source_highlight_text?: string;
  description_source_heading?: string;
  description_source_match_method?: string;
  description_source_confidence?: string;
  text_value?: string;
  sequence?: number;
  fiscal_period_start?: string;
  fiscal_period_end?: string;
  initiative_type?: string;
  /** JSON list of field names whose values are AI-inferred, not extracted. */
  inferred_fields?: string;
  /** Analytic callout kinds normalized at the API boundary. */
  tags?: string[];
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  source?: string;
  review_status?: string;
  stakeholder_relations?: PlanElementStakeholderRelation[];
  measures?: Measure[];
  children?: StrategicPlanElement[];
  /** Goal-shaped commitments attached beneath this element (for example APGs). */
  attached_goals?: Goal[];
  goal_title?: string;
  goal_number?: string;
  objective_title?: string;
  objective_number?: string;
  agency_id?: number;
  agency_name?: string;
  agency_abbreviation?: string;
  document_title?: string;
  document_type?: string;
  plan_type?: string;
  fiscal_year?: string;
}

export interface StoredCitation {
  source?: string;
  page?: number;
  text?: string;
}

export interface QaFinding {
  severity: string;
  target_type?: string;
  target_number?: string;
  target_title?: string;
  issue: string;
  evidence?: string;
  recommendation?: string;
}

export interface Objective {
  id: number;
  goal_id?: number;
  number?: string;
  title: string;
  description?: string;
  description_source_page?: number;
  description_source_text?: string;
  description_source_highlight_text?: string;
  description_source_heading?: string;
  description_source_match_method?: string;
  description_source_confidence?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  source?: string;
  review_flag?: string;
  drift_details?: string;
  agency_mentions?: StakeholderMention[];
  stakeholder_relations?: PlanElementStakeholderRelation[];
  plan_elements?: StrategicPlanElement[];
  measures: Measure[];
}

export interface Goal {
  id: number;
  document_id?: number;
  number?: string;
  title: string;
  /** Stable data classification; display copy continues to use source-authored labels. */
  goal_kind?: string;
  /** The agency's own label for this goal tier, when the source provides one. */
  alias?: string;
  /** Exactly one parent is normally populated for a goal below the plan tier. */
  parent_goal_id?: number;
  parent_objective_id?: number;
  parent_plan_element_id?: number;
  sequence?: number;
  fiscal_period_start?: string;
  fiscal_period_end?: string;
  goal_category?: string;
  /** Pinned to the plan's front page (one pinned item per document). */
  pinned?: boolean;
  subtitle?: string;
  description?: string;
  description_source_page?: number;
  description_source_text?: string;
  description_source_highlight_text?: string;
  description_source_heading?: string;
  description_source_match_method?: string;
  description_source_confidence?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  summary?: string;
  summary_citations?: StoredCitation[];
  agency_mentions?: StakeholderMention[];
  stakeholder_relations?: PlanElementStakeholderRelation[];
  tags?: string[];
  screenshot_path?: string;
  source?: string;
  review_flag?: string;
  drift_details?: string;
  plan_elements?: StrategicPlanElement[];
  /** Measures owned directly by this goal rather than by an objective/element. */
  measures?: Measure[];
  objectives: Objective[];
}

function parseTags(value: unknown): string[] | undefined {
  if (value == null) return undefined;
  const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return values
    .filter((tag): tag is string => typeof tag === "string")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function normalizePlanElementResponse(
  element: OpenApiStrategicPlanElementResponse | StrategicPlanElement
): StrategicPlanElement {
  const attachedGoals = "attached_goals" in element
    ? element.attached_goals
    : undefined;
  return {
    ...element,
    tags: parseTags(element.tags),
    children: element.children?.map(normalizePlanElementResponse),
    attached_goals: attachedGoals?.map(normalizeGoalResponse),
  } as StrategicPlanElement;
}

function normalizeObjectiveResponse(
  objective: OpenApiObjectiveResponse | Objective
): Objective {
  return {
    ...objective,
    plan_elements: objective.plan_elements?.map(normalizePlanElementResponse),
    measures: objective.measures ?? [],
  } as Objective;
}

function normalizeGoalResponse(goal: OpenApiGoalResponse | Goal): Goal {
  return {
    ...goal,
    tags: parseTags(goal.tags),
    plan_elements: goal.plan_elements?.map(normalizePlanElementResponse),
    objectives: (goal.objectives ?? []).map(normalizeObjectiveResponse),
  } as Goal;
}

export interface ReportMeasureFact {
  id: number;
  document_id: number;
  agency_id?: number;
  goal_title?: string;
  objective_number?: string;
  objective_title?: string;
  measure_name: string;
  unit?: string;
  baseline_value?: string;
  baseline_year?: string;
  target_value?: string;
  target_year?: string;
  actual_value?: string;
  actual_year?: string;
  trend?: string;
  source_page?: number;
  linked_objective_id?: number;
  link_confidence?: string;
  link_method?: string;
  link_status?: string;
  source?: string;
}

export interface ExtractionStatus {
  document_id: number;
  status: string;
  message?: string;
  full_extraction_status?: FullExtractionStatus;
  full_extraction_stage?: FullExtractionStage;
  full_extraction_run_id?: string;
  full_extraction_version?: string;
  full_extraction_started_at?: string;
  full_extraction_updated_at?: string;
  full_extraction_completed_at?: string;
}

export interface EvaluationReview {
  document: {
    id: number;
    title: string;
    original_title?: string;
    standardized_title?: string;
    document_type?: string;
    plan_type?: string;
    fiscal_year?: string | number;
    fiscal_period_start?: string;
    fiscal_period_end?: string;
    publication_year?: number;
    administration?: string;
    administration_confidence?: string;
    mission?: string;
    mission_description?: string;
    mission_page?: number;
    vision?: string;
    vision_description?: string;
    vision_page?: number;
    values?: string[];
    values_pages?: number[];
    qa_status?: string;
    qa_confidence?: string;
    qa_model?: string;
    qa_checked_at?: string;
    qa_findings?: QaFinding[];
    full_extraction_status?: FullExtractionStatus;
    full_extraction_stage?: FullExtractionStage;
    full_extraction_run_id?: string;
    full_extraction_version?: string;
    full_extraction_started_at?: string;
    full_extraction_updated_at?: string;
    full_extraction_completed_at?: string;
    agency_id?: number;
    agency_name?: string;
    agency_abbreviation?: string;
    file_path: string;
    pdf_url?: string;
  };
  llm_goals: Goal[];
  // Plan-level elements with no goal/objective home (e.g. NSF's strategic
  // learning agenda); sub-questions arrive nested in children.
  document_elements?: StrategicPlanElement[];
  // PLAN-level org roster rows (no goal/objective home), carrying per-plan
  // contribution narratives (e.g. NDCS's program-agency responsibilities).
  document_stakeholder_relations?: PlanElementStakeholderRelation[];
}

export interface PlanConnectionAnchor {
  id: number;
  number?: string | null;
  title: string;
}

export interface PlanConnectionSourcePlan {
  id: number;
  title: string;
  agency_name: string;
  agency_abbreviation?: string | null;
}

export type PlanConnectionSourceType =
  | "strategic_plan"
  | "ai_use_case_inventory"
  | "congressional_budget_justification";

/**
 * Source metadata shared by document-derived and inventory-derived
 * connections. `source_plan` remains on the response during the API
 * transition so older published strategic-plan runs keep rendering.
 */
export interface PlanConnectionSource {
  key?: string | null;
  type?: PlanConnectionSourceType | string | null;
  label: string;
  title: string;
  organization_name: string;
  abbreviation?: string | null;
  url?: string | null;
  external_id?: string | null;
}

export interface PlanConnectionTarget {
  type: string;
  id: number | string;
  key?: string | null;
  number?: string | null;
  title: string;
  profile_href: string;
}

export interface PlanConnectionListItem {
  id?: number | null;
  connection_key?: string | null;
  source_type?: PlanConnectionSourceType;
  anchor_goal: PlanConnectionAnchor;
  anchor_objective: PlanConnectionAnchor;
  source?: PlanConnectionSource | null;
  source_plan?: PlanConnectionSourcePlan | null;
  target: PlanConnectionTarget;
  summary: string;
  connection_type: string;
  confidence: string | null;
}

export interface PlanConnectionsResponse {
  document_id: number;
  available: boolean;
  run_id: number | null;
  provider?: string | null;
  model?: string | null;
  generation_mode?: string | null;
  reviewer_provider?: string | null;
  reviewer_model?: string | null;
  reviewer_mode?: string | null;
  prompt_version?: string | null;
  scoring_version?: string | null;
  published_at: string | null;
  total: number;
  source_types?: PlanConnectionSourceType[];
  connections: PlanConnectionListItem[];
  runs?: Array<{
    id: number;
    run_id?: number;
    source_type: PlanConnectionSourceType;
    published_at?: string | null;
  }>;
}

export interface PlanConnectionEvidence {
  id: number | string;
  side: string;
  document_id?: number | null;
  document_title?: string | null;
  entity_type: string;
  entity_id: number | string;
  entity_number?: string | null;
  entity_title: string;
  profile_href?: string | null;
  source_url?: string | null;
  field_label?: string | null;
  source_field: string;
  source_page?: number | null;
  quote: string;
}

export interface PlanConnectionDetail extends PlanConnectionListItem {
  analysis?: string[];
  opportunities?: string[];
  rationale?: string;
  potential_actions?: string[];
  evidence: PlanConnectionEvidence[];
  scores: Record<string, unknown>;
  reviewer_outputs: unknown[];
  adjudication: Record<string, unknown>;
  run_id: number;
  provider: string;
  model: string;
  generation_mode: string;
  reviewer_provider: string;
  reviewer_model: string;
  reviewer_mode: string;
  prompt_version?: string | null;
  scoring_version?: string | null;
  published_at: string;
}

export interface Theme {
  name: string;
  count: number;
  agencies: string[];
}

export interface GoalFilters {
  agency_id?: number;
  tag?: string;
  fiscal_year?: number;
}

export interface MeasureFilters {
  agency_id?: number;
  trend?: string;
  fiscal_year?: number;
}

export interface PlanElementFilters {
  document_id?: number;
  goal_id?: number;
  objective_id?: number;
  element_type?: string;
}

interface PaginatedWireResponse<Item> {
  data?: Item[];
  total?: number;
  limit?: number;
  offset?: number;
}
type DocumentsWireResponse = ApiResponseContract<
  "list_documents_api_documents_get",
  PaginatedWireResponse<OpenApiDocumentResponse>
>;
type AgenciesWireResponse = ApiResponseContract<
  "list_agencies_api_agencies_get",
  PaginatedWireResponse<OpenApiAgencyResponse>
>;
type GoalsWireResponse = ApiResponseContract<
  "list_goals_api_goals_get",
  PaginatedWireResponse<OpenApiGoalResponse>
>;
type MeasuresWireResponse = ApiResponseContract<
  "list_measures_api_measures_get",
  PaginatedWireResponse<Measure>
>;
type PlanElementsWireResponse = ApiResponseContract<
  "list_plan_elements_api_plan_elements_get",
  PaginatedWireResponse<OpenApiStrategicPlanElementResponse>
>;

// ── API Functions ──────────────────────────────────────────────────

export async function getOpenApiSchema<T>(signal?: AbortSignal): Promise<T> {
  const { data } = await api.get<T>("/openapi.json", { signal });
  return data;
}

export async function getDocuments(): Promise<Document[]> {
  const pageSize = 1000;
  let offset = 0;
  let allDocuments: Document[] = [];

  while (true) {
    const { data } = await api.get<DocumentsWireResponse>("/documents", {
      params: { limit: pageSize, offset },
    });
    const page = data.data ?? [];
    allDocuments = allDocuments.concat(page as Document[]);

    if (page.length < pageSize) {
      break;
    }

    const total = data.total ?? null;
    offset += page.length;
    if (total !== null && offset >= total) {
      break;
    }
  }

  return allDocuments;
}

export async function getDocument(id: number): Promise<Document> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_document_api_documents__document_id__get">
  >(`/documents/${id}`);
  return data as Document;
}

export async function getExtractionStatus(
  documentId: number
): Promise<ExtractionStatus> {
  const { data } = await api.get<
    ApiResponseContract<
      "get_extraction_status_api_extraction_status__document_id__get",
      ExtractionStatus
    >
  >(`/extraction-status/${documentId}`);
  return data;
}

export async function getExtraction(
  documentId: number
): Promise<Goal[]> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_extracted_data_api_extraction__document_id__get">
  >(`/extraction/${documentId}`);
  return data.map(normalizeGoalResponse);
}

export async function getReportMeasureFacts(
  documentId: number
): Promise<ReportMeasureFact[]> {
  const { data } = await api.get<
    ApiResponseContract<
      "get_report_measure_facts_api_report_measures__document_id__get",
      ReportMeasureFact[]
    >
  >(`/report-measures/${documentId}`);
  return data;
}

export async function getEvaluationReview(
  documentId: number
): Promise<EvaluationReview> {
  const { data } = await api.get<
    ApiSuccessResponse<"review_single_document_api_evaluation__document_id__review_get">
  >(`/evaluation/${documentId}/review`);
  return {
    ...data,
    llm_goals: data.llm_goals.map(normalizeGoalResponse),
    document_elements: data.document_elements?.map(normalizePlanElementResponse),
  } as EvaluationReview;
}

export async function getDocumentConnections(
  documentId: number,
  params?: { q?: string },
  signal?: AbortSignal
): Promise<PlanConnectionsResponse> {
  const { data } = await api.get<
    ApiSuccessResponse<"list_document_connections_api_documents__document_id__connections_get">
  >(`/documents/${documentId}/connections`, {
    params,
    signal,
  });
  return {
    ...data,
    run_id: data.run_id ?? null,
    published_at: data.published_at ?? null,
    total: data.total ?? 0,
    source_types: data.source_types as PlanConnectionSourceType[] | undefined,
    connections: (data.connections ?? []) as PlanConnectionListItem[],
    runs: data.runs?.map((run) => ({
      ...run,
      run_id: run.id,
      source_type: run.source_type as PlanConnectionSourceType,
    })),
  };
}

export async function getConnection(
  connectionId: number | string,
  signal?: AbortSignal
): Promise<PlanConnectionDetail> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_connection_detail_api_connections__connection_key__get">
  >(`/connections/${encodeURIComponent(connectionId)}`, { signal });
  return {
    ...data,
    source_type: data.source_type as PlanConnectionSourceType,
    evidence: data.evidence ?? [],
    scores: data.scores ?? {},
    reviewer_outputs: data.reviewer_outputs ?? [],
    adjudication: data.adjudication ?? {},
  } as PlanConnectionDetail;
}

export function documentConnectionsCsvUrl(
  documentId: number,
  q: string,
  sourceType?: PlanConnectionSourceType | null
): string {
  const params = new URLSearchParams({ q });
  if (sourceType) params.set("source_type", sourceType);
  return `/api/documents/${documentId}/connections.csv?${params.toString()}`;
}

export function documentPdfUrl(documentId: number): string {
  return `/api/documents/${documentId}/pdf`;
}

export async function getAgencies(signal?: AbortSignal): Promise<Agency[]> {
  const { data } = await api.get<AgenciesWireResponse>("/agencies", {
    params: { limit: 200 },
    signal,
  });
  return (data.data ?? []) as Agency[];
}

export async function getGoals(filters?: GoalFilters): Promise<Goal[]> {
  const { data } = await api.get<GoalsWireResponse>("/goals", {
    params: { limit: 1000, ...filters },
  });
  const goals = data.data ?? [];
  return goals.map(normalizeGoalResponse);
}

export async function getMeasures(filters?: MeasureFilters): Promise<Measure[]> {
  // The API caps limit at 1000 (2000 used to 422).
  const { data } = await api.get<MeasuresWireResponse>("/measures", {
    params: { limit: 1000, ...filters },
  });
  return data.data ?? [];
}

export interface ObjectiveListItem {
  id: number;
  goal_id?: number;
  document_id?: number;
  agency_id?: number;
  number?: string;
  title: string;
  description?: string;
  description_source_page?: number;
  description_source_text?: string;
  description_source_highlight_text?: string;
  description_source_heading?: string;
  description_source_match_method?: string;
  description_source_confidence?: string;
  source_page?: number;
  source_text?: string;
  source_highlight_text?: string;
  source_heading?: string;
  source_match_method?: string;
  source_confidence?: string;
  goal_title?: string;
  goal_number?: string;
  agency_name?: string;
  agency_abbreviation?: string;
  document_title?: string;
  document_type?: string;
  fiscal_year?: string;
  measure_count?: number;
}

type ObjectivesWireResponse = ApiResponseContract<
  "list_objectives_api_objectives_get",
  PaginatedWireResponse<ObjectiveListItem>
>;

export async function getObjectives(): Promise<ObjectiveListItem[]> {
  const { data } = await api.get<ObjectivesWireResponse>("/objectives", {
    params: { limit: 1000 },
  });
  return data.data ?? [];
}

export async function getPlanElements(
  filters?: PlanElementFilters
): Promise<StrategicPlanElement[]> {
  const { data } = await api.get<PlanElementsWireResponse>("/plan-elements", {
    params: { limit: 2000, ...filters },
  });
  const elements = data.data ?? [];
  return elements.map(normalizePlanElementResponse);
}

export async function getPlanElement(id: number): Promise<StrategicPlanElement> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_plan_element_api_plan_elements__element_id__get">
  >(`/plan-elements/${id}`);
  return normalizePlanElementResponse(data);
}

export async function getThemes(): Promise<Theme[]> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_themes_api_themes_get">
  >("/themes");
  return data.map((theme) => ({
    name: theme.theme,
    count: theme.goal_count,
    agencies: theme.agencies ?? [],
  }));
}

// ── New Types ───────────────────────────────────────────────────────

export interface AgencyProfile {
  id: number;
  name: string;
  abbreviation: string;
  goal_count: number;
  objective_count: number;
  measure_count: number;
  document_count: number;
  measures_improving: number;
  measures_declining: number;
  measures_stable: number;
  measures_unknown: number;
  goals: Goal[];
  documents: Document[];
  themes: string[];
}

export interface SearchResult {
  type: "plan" | "goal" | "objective" | "measure" | "plan_element";
  id: number;
  title?: string;
  name?: string;
  description?: string;
  excerpt?: string;
  matched_field?: string;
  source_page?: number;
  agency_name?: string;
  agency_abbreviation?: string;
  agency_id?: number;
  agency_code?: string;
  document_id?: number;
  document_title?: string;
  profile_href?: string;
  goal_id?: number;
  goal_number?: string;
  parent_goal?: string;
  objective_id?: number;
  objective_number?: string;
  parent_objective?: string;
  element_type?: string;
  element_label?: string;
}

export interface SearchCounts {
  agencies: number;
  plans: number;
  goals: number;
  objectives: number;
  measures: number;
  excerpts: number;
}

export interface SearchCatalogCounts {
  agencies: number;
  plans: number;
  goals: number;
  objectives: number;
  measures: number;
  questions: number;
  excerpts: number;
}

export interface SearchPlanBreakdown {
  document_id: number;
  document_title: string;
  agency_id?: number;
  agency_name?: string;
  agency_abbreviation?: string;
  excerpt_count: number;
}

export interface SearchResponse {
  query: string;
  total: number;
  counts: SearchCounts;
  plans: SearchPlanBreakdown[];
  results: SearchResult[];
}

export type SearchCatalogGroupType =
  | "plan"
  | "goal"
  | "objective"
  | "measure"
  | "question";
export type SearchCatalogEntityType =
  | "document"
  | "goal"
  | "objective"
  | "measure"
  | "plan_element";
export type SearchCatalogOrder = "document" | "balanced";

interface SearchCatalogGroupBase {
  id: number;
  title: string;
  number?: string;
  document_id: number;
  document_title: string;
  fiscal_year?: string;
  fiscal_period_start?: string;
  fiscal_period_end?: string;
  agency_id?: number;
  agency_name?: string;
  agency_abbreviation?: string;
  profile_href: string;
  excerpt_count: number;
  excerpts: SearchResult[];
  has_more: boolean;
}

export type SearchCatalogGroup =
  | (SearchCatalogGroupBase & { kind: "plan"; entity_type: "document" })
  | (SearchCatalogGroupBase & { kind: "goal"; entity_type: "goal" })
  | (SearchCatalogGroupBase & {
      kind: "objective";
      entity_type: "objective";
    })
  | (SearchCatalogGroupBase & { kind: "measure"; entity_type: "measure" })
  | (SearchCatalogGroupBase & {
      kind: "question";
      entity_type: "plan_element";
    });

export interface SearchCatalogResponse {
  query: string;
  total_excerpts: number;
  total_groups: number;
  counts: SearchCatalogCounts;
  plans: SearchPlanBreakdown[];
  agencies: SearchAgencyBreakdown[];
  groups: SearchCatalogGroup[];
}

export interface SearchAgencyBreakdown {
  agency_id: number;
  agency_name: string;
  agency_abbreviation?: string;
  is_cfo_act_agency: boolean;
  element_count: number;
  plan_count: number;
  goal_count: number;
  objective_count: number;
  measure_count: number;
  question_count: number;
}

export interface SearchGroupExcerptsResponse {
  query: string;
  group_kind: SearchCatalogGroupType;
  entity_type: SearchCatalogEntityType;
  group_id: number;
  total: number;
  results: SearchResult[];
}

export interface ThemeDetail {
  theme: string;
  total_goals: number;
  total_agencies: number;
  agencies: {
    id: number;
    name: string;
    abbreviation: string;
    goals: Goal[];
  }[];
}

// ── Plans (PMA priorities) Types ────────────────────────────────────

export interface PlanAgencySummary {
  id: number;
  name: string;
  abbreviation?: string;
  agency_code?: string;
  source_key?: string;
  goal_count: number;
  objective_count: number;
  match_count: number;
}

export interface PlanSummary {
  agency_count: number;
  plan_count: number;
  goal_count: number;
  objective_count: number;
  match_count: number;
  agencies: PlanAgencySummary[];
}

export interface PlanObjective {
  id: number;
  goal_id: number;
  slug: string;
  title: string;
  scraped_at?: string;
  match_count: number;
}

export interface PlanGoal {
  id: number;
  plan_id: number;
  agency_id?: number | null;
  slug: string;
  title: string;
  description?: string | null;
  scraped_at?: string;
  objectives: PlanObjective[];
  match_count: number;
}

export interface Plan {
  id: number;
  slug: string;
  title: string;
  source_url: string;
  scraped_at?: string;
  goals: PlanGoal[];
  match_count: number;
}

export interface ObjectiveMatch {
  press_release_id: number;
  url: string;
  title: string;
  source?: string | null;
  published_at?: string | null;
  status: string;
  confidence?: string | null;
  rationale?: string | null;
  evidence_snippets: string[];
  model?: string | null;
  matched_at?: string;
}

export interface ObjectiveMatches {
  objective_id: number;
  total: number;
  match_count: number;
  nonmatch_count: number;
  results: ObjectiveMatch[];
}

export interface PressReleaseSourceSummary {
  source: string;
  total: number;
  attempt_count: number;
  match_count: number;
  nonmatch_count: number;
}

export interface PressReleaseListItem {
  id: number;
  title: string;
  url: string;
  source?: string | null;
  published_at?: string | null;
  scraped_at?: string;
  last_seen_at?: string;
  attempt_count: number;
  match_count: number;
  nonmatch_count: number;
}

export interface PressReleaseListResponse {
  data: PressReleaseListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface PressReleaseMatchAttempt {
  id: number;
  objective_id: number;
  objective_title: string;
  objective_number?: string | null;
  goal_id: number;
  goal_title: string;
  goal_number?: string | null;
  status: string;
  confidence?: string | null;
  rationale?: string | null;
  evidence_snippets: string[];
  /** Which spine node under the objective this verdict was scored against
   *  (the objective statement itself, or one of its sub-objectives/strategies/etc). */
  strategic_plan_element_id?: number | null;
  element_type?: string | null;
  element_number?: string | null;
  element_title?: string | null;
  win_title?: string | null;
  win_description?: string | null;
  scope_tag?: string | null;
  geographies: WinImpactGeographyItem[];
  populations: WinImpactPopulationItem[];
  key_stats: WinImpactKeyStatItem[];
  organization_mentions: WinImpactOrganizationMention[];
  model?: string | null;
  matched_at?: string;
}

export interface PressReleaseWinItem {
  id: number;
  press_release_id: number;
  press_release_title: string;
  press_release_url: string;
  press_release_published_at?: string | null;
  objective_id: number;
  objective_title: string;
  objective_number?: string | null;
  goal_id: number;
  goal_title: string;
  goal_number?: string | null;
  confidence?: string | null;
  alignment_status?: string | null;
  rationale?: string | null;
  evidence_snippets: string[];
  strategic_plan_element_id?: number | null;
  element_type?: string | null;
  element_number?: string | null;
  element_title?: string | null;
  win_title?: string | null;
  win_description?: string | null;
  scope_tag?: string | null;
  geographies: WinImpactGeographyItem[];
  populations: WinImpactPopulationItem[];
  key_stats: WinImpactKeyStatItem[];
  organization_mentions: WinImpactOrganizationMention[];
  model?: string | null;
  matched_at?: string | null;
}

export interface PressReleaseWinsResponse {
  wins: PressReleaseWinItem[];
  no_match_release_count: number;
}

export interface PressReleaseDetail {
  id: number;
  title: string;
  url: string;
  source?: string | null;
  published_at?: string | null;
  body_text: string;
  scraped_at?: string;
  last_seen_at?: string;
  attempt_count: number;
  match_count: number;
  nonmatch_count: number;
  matches: PressReleaseMatchAttempt[];
}

export interface WinImpactGeographyItem {
  id: number;
  geography: string;
  confidence?: string | null;
}

export interface WinImpactPopulationItem {
  id: number;
  population: string;
  confidence?: string | null;
}

export interface WinImpactKeyStatItem {
  id: number;
  stat: string;
  confidence?: string | null;
}

export interface WinImpactOrganizationMention {
  id: number;
  press_release_id: number;
  agency_id: number;
  mention_text: string;
  evidence_text?: string | null;
  source_page?: number | null;
  mention_role?: string | null;
  relationship_summary?: string | null;
  match_method?: string | null;
  confidence?: string | null;
  agency_name?: string | null;
  agency_abbreviation?: string | null;
}

export interface WinImpactMatch {
  id: number;
  press_release_id: number;
  goal_id?: number | null;
  objective_id?: number | null;
  scope_tag_id?: number | null;
  scope_tag?: string | null;
  status: string;
  confidence?: string | null;
  rationale?: string | null;
  evidence_snippets: string[];
  model?: string | null;
  matched_at?: string | null;
  geographies?: WinImpactGeographyItem[];
  populations?: WinImpactPopulationItem[];
  key_stats?: WinImpactKeyStatItem[];
  organization_mentions?: WinImpactOrganizationMention[];
}

export interface WinImpactMatchFilters {
  agency_id?: number;
  goal_id?: number;
  objective_id?: number;
  press_release_id?: number;
  population_id?: number;
  geography_id?: number;
  limit?: number;
  offset?: number;
}

// ── New API Functions ───────────────────────────────────────────────

export async function getAgencyProfile(id: number): Promise<AgencyProfile> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_agency_profile_api_agencies__agency_id__profile_get">
  >(`/agencies/${id}/profile`);
  return {
    ...data,
    goals: (data.goals ?? []).map(normalizeGoalResponse),
  } as AgencyProfile;
}

export async function search(
  q: string,
  filters?: {
    a11_term?: A11Part6Term;
    node_type?: SearchResult["type"];
    agency_id?: number;
    document_id?: number;
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal
): Promise<SearchResponse> {
  const { data } = await api.get<
    ApiResponseContract<"search_api_search_get", SearchResponse>
  >("/search", {
    params: { q, ...filters },
    signal,
  });
  return data;
}

export async function searchCatalog(
  q?: string,
  filters?: {
    a11_term?: A11Part6Term;
    agency_id?: number;
    document_id?: number;
    group_kind?: SearchCatalogGroupType;
    order?: SearchCatalogOrder;
    topline_goals_only?: boolean;
    group_limit?: number;
    group_offset?: number;
    excerpt_limit?: number;
  },
  signal?: AbortSignal
): Promise<SearchCatalogResponse> {
  const { data } = await api.get<
    ApiResponseContract<"search_catalog_api_search_catalog_get", SearchCatalogResponse>
  >("/search/catalog", {
    params: { ...(q ? { q } : {}), ...filters },
    signal,
  });
  return data;
}

export async function searchGroupExcerpts(
  q: string,
  groupKind: SearchCatalogGroupType,
  entityType: SearchCatalogEntityType,
  groupId: number,
  filters?: { a11_term?: A11Part6Term; limit?: number; offset?: number },
  signal?: AbortSignal
): Promise<SearchGroupExcerptsResponse> {
  const { data } = await api.get<
    ApiResponseContract<
      "search_group_excerpts_api_search_catalog__group_kind___group_id__excerpts_get",
      SearchGroupExcerptsResponse
    >
  >(
    `/search/catalog/${groupKind}/${groupId}/excerpts`,
    {
      params: { q, entity_type: entityType, ...filters },
      signal,
    }
  );
  return data;
}

export async function getThemeDetail(tag: string): Promise<ThemeDetail> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_theme_detail_api_themes__tag__get">
  >(`/themes/${encodeURIComponent(tag)}`);
  return {
    theme: data.theme,
    total_goals: data.total_goals ?? 0,
    total_agencies: data.total_agencies ?? 0,
    agencies: (data.agencies ?? []).map((agency) => ({
      id: agency.id,
      name: agency.name,
      abbreviation: agency.abbreviation ?? "",
      goals: (agency.goals ?? []).map((goal) => ({
        ...goal,
        objectives: [],
      } as Goal)),
    })),
  };
}

export async function getPlanSummary(
  signal?: AbortSignal
): Promise<PlanSummary> {
  const { data } = await api.get<
    ApiResponseContract<"get_plan_summary_api_plans_summary_get", PlanSummary>
  >("/plans/summary", { signal });
  return data;
}

export async function getPlans(params?: { agency_source?: string }): Promise<Plan[]> {
  const { data } = await api.get<
    ApiResponseContract<"list_plans_api_plans_get", Plan[]>
  >("/plans", { params });
  return data;
}

export async function getGoal(goalId: number): Promise<Goal> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_goal_api_goals__goal_id__get">
  >(`/goals/${goalId}`);
  return normalizeGoalResponse(data);
}

export interface ObjectiveDetail extends Objective {
  document_id?: number;
  agency_id?: number;
  goal_title?: string;
  goal_number?: string;
  goal_alias?: string;
  agency_name?: string;
  agency_abbreviation?: string;
  document_title?: string;
  fiscal_year?: string;
}

export async function getObjectiveDetail(objectiveId: number): Promise<ObjectiveDetail> {
  const { data } = await api.get<
    ApiSuccessResponse<"get_objective_api_objectives__objective_id__get">
  >(`/objectives/${objectiveId}`);
  return normalizeObjectiveResponse(data) as ObjectiveDetail;
}

export async function getMeasureDetail(measureId: number): Promise<Measure> {
  const { data } = await api.get<
    ApiResponseContract<"get_measure_api_measures__measure_id__get", Measure>
  >(`/measures/${measureId}`);
  return data;
}

export interface GoalObjectiveMatchCounts {
  goal_id: number;
  total_match_count: number;
  objectives: { objective_id: number; match_count: number }[];
}

export async function getGoalObjectiveMatchCounts(
  goalId: number,
  params?: { agency_source?: string }
): Promise<GoalObjectiveMatchCounts> {
  const { data } = await api.get<
    ApiResponseContract<
      "get_goal_objective_match_counts_api_goals__goal_id__objective_match_counts_get",
      GoalObjectiveMatchCounts
    >
  >(`/goals/${goalId}/objective-match-counts`, { params });
  return data;
}

export async function getObjectiveMatches(
  objectiveId: number,
  params?: { include_nonmatches?: boolean; agency_source?: string }
): Promise<ObjectiveMatches> {
  const { data } = await api.get<
    ApiResponseContract<
      "get_objective_matches_api_objectives__objective_id__matches_get",
      ObjectiveMatches
    >
  >(`/objectives/${objectiveId}/matches`, { params });
  return data;
}

export async function getPressReleaseSources(
  signal?: AbortSignal
): Promise<PressReleaseSourceSummary[]> {
  const { data } = await api.get<
    ApiResponseContract<
      "list_press_release_sources_api_press_releases_sources_get",
      PressReleaseSourceSummary[]
    >
  >("/press-releases/sources", { signal });
  return data;
}

export async function getPressReleases(params?: {
  source?: string;
  goal_id?: number;
  objective_id?: number;
  limit?: number;
  offset?: number;
}): Promise<PressReleaseListResponse> {
  const { data } = await api.get<
    ApiResponseContract<
      "list_press_releases_api_press_releases_get",
      PressReleaseListResponse
    >
  >("/press-releases", { params });
  return data;
}

export async function getPressReleaseDetail(
  id: number,
  params?: { goal_id?: number; objective_id?: number }
): Promise<PressReleaseDetail> {
  const { data } = await api.get<
    ApiResponseContract<
      "get_press_release_api_press_releases__press_release_id__get",
      PressReleaseDetail
    >
  >(`/press-releases/${id}`, { params });
  return data;
}

export async function getPressReleaseWins(params?: {
  source?: string;
  goal_id?: number;
  objective_id?: number;
}): Promise<PressReleaseWinsResponse> {
  const { data } = await api.get<
    ApiResponseContract<
      "list_press_release_wins_api_press_releases_wins_get",
      PressReleaseWinsResponse
    >
  >("/press-releases/wins", { params });
  return data;
}

export async function getWinImpactMatches(
  filters?: WinImpactMatchFilters
): Promise<WinImpactMatch[]> {
  const { data } = await api.get<
    ApiResponseContract<
      "list_win_impact_matches_api_win_impact_get",
      WinImpactMatch[]
    >
  >("/win-impact", { params: filters });
  return data;
}

export default api;
