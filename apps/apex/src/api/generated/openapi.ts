/**
 * Generated from the local FastAPI OpenAPI contract and reviewed frontend
 * operation allowlist. Do not edit by hand.
 *
 * Regenerate with:
 *   python scripts/check_frontend_api_contract.py --print-types
 */

export type AgencyMentionResponse = {
  agency_abbreviation?: (string | null);
  agency_id: number;
  agency_name?: (string | null);
  confidence?: (string | null);
  evidence_text?: (string | null);
  id: number;
  match_method?: (string | null);
  mention_role?: (string | null);
  mention_text: string;
  relationship_summary?: (string | null);
  source_page?: (number | null);
};

export type AgencyProfileResponse = {
  abbreviation?: (string | null);
  agency_code?: (string | null);
  document_count?: number;
  documents?: Array<DocumentResponse>;
  goal_count?: number;
  goals?: Array<GoalResponse>;
  id: number;
  measure_count?: number;
  measures_declining?: number;
  measures_improving?: number;
  measures_stable?: number;
  measures_unknown?: number;
  name: string;
  objective_count?: number;
  themes?: Array<string>;
};

export type AgencyResponse = {
  abbreviation?: (string | null);
  agency_code?: (string | null);
  created_at?: (string | null);
  goal_count?: number;
  id: number;
  is_cfo_act_agency?: (boolean | null);
  name: string;
  parent_agency_abbreviation?: (string | null);
  parent_agency_id?: (number | null);
  parent_agency_name?: (string | null);
};

export type DocumentResponse = {
  administration?: (string | null);
  administration_confidence?: (string | null);
  agency_abbreviation?: (string | null);
  agency_code?: (string | null);
  agency_id?: (number | null);
  agency_is_cfo_act_agency?: (boolean | null);
  agency_name?: (string | null);
  agency_parent_abbreviation?: (string | null);
  agency_parent_code?: (string | null);
  agency_parent_id?: (number | null);
  agency_parent_name?: (string | null);
  document_type?: (string | null);
  file_path: string;
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  fiscal_year?: (string | null);
  full_extraction_completed_at?: (string | null);
  full_extraction_run_id?: (string | null);
  full_extraction_stage?: ("recon" | "spine" | "extract" | "audit" | "ui" | "accept" | null);
  full_extraction_started_at?: (string | null);
  full_extraction_status?: ("pending" | "running" | "needs_review" | "accepted" | null);
  full_extraction_updated_at?: (string | null);
  full_extraction_version?: (string | null);
  goal_count?: number;
  id: number;
  ingested_at?: (string | null);
  ingestion_method?: (string | null);
  ingestion_notes?: (string | null);
  ingestion_status?: (string | null);
  measure_count?: number;
  mission?: (string | null);
  mission_page?: (number | null);
  objective_count?: number;
  original_title?: (string | null);
  pdf_url?: (string | null);
  plan_type?: (string | null);
  publication_year?: (number | null);
  qa_checked_at?: (string | null);
  qa_confidence?: (string | null);
  qa_findings?: Array<QaFindingResponse>;
  qa_model?: (string | null);
  qa_status?: (string | null);
  source_hash?: (string | null);
  source_url?: (string | null);
  stakeholder_relations?: Array<StakeholderRelationResponse>;
  standardized_title?: (string | null);
  status?: string;
  title: string;
  values?: Array<string>;
  values_pages?: Array<number>;
  vision?: (string | null);
  vision_page?: (number | null);
};

export type EvaluationReviewDocumentResponse = {
  administration?: (string | null);
  administration_confidence?: (string | null);
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  document_type?: (string | null);
  file_path: string;
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  fiscal_year?: (string | null);
  full_extraction_completed_at?: (string | null);
  full_extraction_run_id?: (string | null);
  full_extraction_stage?: ("recon" | "spine" | "extract" | "audit" | "ui" | "accept" | null);
  full_extraction_started_at?: (string | null);
  full_extraction_status?: ("pending" | "running" | "needs_review" | "accepted" | null);
  full_extraction_updated_at?: (string | null);
  full_extraction_version?: (string | null);
  id: number;
  mission?: (string | null);
  mission_description?: (string | null);
  mission_page?: (number | null);
  original_title?: (string | null);
  pdf_url?: (string | null);
  plan_type?: (string | null);
  publication_year?: (number | null);
  qa_checked_at?: (string | null);
  qa_confidence?: (string | null);
  qa_findings?: Array<QaFindingResponse>;
  qa_model?: (string | null);
  qa_status?: (string | null);
  standardized_title?: (string | null);
  title: string;
  values?: Array<string>;
  values_pages?: Array<number>;
  vision?: (string | null);
  vision_description?: (string | null);
  vision_page?: (number | null);
};

export type EvaluationReviewResponse = {
  document: EvaluationReviewDocumentResponse;
  document_elements?: Array<StrategicPlanElementResponse>;
  document_stakeholder_relations?: Array<StakeholderRelationResponse>;
  llm_goals: Array<GoalResponse>;
};

export type ExtractionStatus = {
  attempt_count?: number;
  document_id: number;
  full_extraction_completed_at?: (string | null);
  full_extraction_run_id?: (string | null);
  full_extraction_stage?: ("recon" | "spine" | "extract" | "audit" | "ui" | "accept" | null);
  full_extraction_started_at?: (string | null);
  full_extraction_status?: ("pending" | "running" | "needs_review" | "accepted" | null);
  full_extraction_updated_at?: (string | null);
  full_extraction_version?: (string | null);
  goal_count?: number;
  max_attempts?: number;
  message?: (string | null);
  qa_status?: (string | null);
  status: string;
};

export type GoalObjectiveMatchCountsResponse = {
  goal_id: number;
  objectives?: Array<ObjectiveMatchCountItem>;
  total_match_count?: number;
};

export type GoalResponse = {
  agency_id?: (number | null);
  agency_mentions?: Array<AgencyMentionResponse>;
  alias?: (string | null);
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  document_id?: (number | null);
  drift_details?: (string | null);
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  goal_category?: (string | null);
  goal_kind?: (string | null);
  id: number;
  measures?: Array<MeasureResponse>;
  number?: (string | null);
  objectives?: Array<ObjectiveResponse>;
  parent_goal_id?: (number | null);
  parent_objective_id?: (number | null);
  parent_plan_element_id?: (number | null);
  pinned?: (boolean | null);
  plan_elements?: Array<StrategicPlanElementResponse>;
  review_flag?: (string | null);
  screenshot_path?: (string | null);
  sequence?: (number | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder_relations?: Array<StakeholderRelationResponse>;
  subtitle?: (string | null);
  summary?: (string | null);
  summary_citations?: Array<StoredCitationResponse>;
  tags?: (string | null);
  title: string;
};

export type MeasureListItemResponse = {
  actual_value?: (string | null);
  actual_year?: (string | null);
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_label?: (string | null);
  agency_name?: (string | null);
  baseline_value?: (string | null);
  baseline_year?: (string | null);
  data_source?: (string | null);
  description?: (string | null);
  document_id?: (number | null);
  document_title?: (string | null);
  element_agency_label?: (string | null);
  element_title?: (string | null);
  element_type?: (string | null);
  fiscal_year?: (string | null);
  goal_id?: (number | null);
  goal_number?: (string | null);
  goal_title?: (string | null);
  historical_trends?: (string | null);
  id: number;
  indicator_type?: (string | null);
  keyness?: (string | null);
  measurement_instances?: Array<MeasurementInstanceResponse>;
  name: string;
  number?: (string | null);
  objective_id?: (number | null);
  objective_number?: (string | null);
  objective_title?: (string | null);
  rationale?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  strategic_plan_element_id?: (number | null);
  target_setting_method?: (string | null);
  target_value?: (string | null);
  target_year?: (string | null);
  trend?: (string | null);
  unit?: (string | null);
};

export type MeasureResponse = {
  actual_value?: (string | null);
  actual_year?: (string | null);
  agency_label?: (string | null);
  baseline_value?: (string | null);
  baseline_year?: (string | null);
  data_source?: (string | null);
  description?: (string | null);
  goal_id?: (number | null);
  historical_trends?: (string | null);
  id: number;
  indicator_type?: (string | null);
  keyness?: (string | null);
  measurement_instances?: Array<MeasurementInstanceResponse>;
  name: string;
  number?: (string | null);
  objective_id?: (number | null);
  rationale?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  strategic_plan_element_id?: (number | null);
  target_setting_method?: (string | null);
  target_value?: (string | null);
  target_year?: (string | null);
  trend?: (string | null);
  unit?: (string | null);
};

export type MeasurementInstanceResponse = {
  actual_value?: (string | null);
  actual_year?: (string | null);
  agency_label?: (string | null);
  baseline_value?: (string | null);
  baseline_year?: (string | null);
  end_date?: (string | null);
  id: number;
  performance_indicator_id: number;
  period_type?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  start_date?: (string | null);
  target_value?: (string | null);
  target_year?: (string | null);
};

export type ObjectiveDetailResponse = {
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_mentions?: Array<AgencyMentionResponse>;
  agency_name?: (string | null);
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  document_id?: (number | null);
  document_title?: (string | null);
  document_type?: (string | null);
  drift_details?: (string | null);
  fiscal_year?: (string | null);
  goal_alias?: (string | null);
  goal_id?: (number | null);
  goal_number?: (string | null);
  goal_tags?: Array<string>;
  goal_title?: (string | null);
  id: number;
  measures?: Array<MeasureResponse>;
  number?: (string | null);
  plan_elements?: Array<StrategicPlanElementResponse>;
  plan_type?: (string | null);
  review_flag?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder_relations?: Array<StakeholderRelationResponse>;
  title: string;
};

export type ObjectiveListItemResponse = {
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  document_id?: (number | null);
  document_title?: (string | null);
  document_type?: (string | null);
  fiscal_year?: (string | null);
  goal_alias?: (string | null);
  goal_id?: (number | null);
  goal_number?: (string | null);
  goal_tags?: Array<string>;
  goal_title?: (string | null);
  id: number;
  measure_count?: number;
  number?: (string | null);
  plan_type?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  title: string;
};

export type ObjectiveMatchCountItem = {
  match_count?: number;
  objective_id: number;
};

export type ObjectiveMatchResponse = {
  alignment_status?: (string | null);
  confidence?: (string | null);
  evidence_snippets?: Array<string>;
  matched_at?: (string | null);
  model?: (string | null);
  press_release_id: number;
  published_at?: (string | null);
  rationale?: (string | null);
  source?: (string | null);
  status: string;
  title: string;
  url: string;
};

export type ObjectiveMatchesResponse = {
  match_count?: number;
  nonmatch_count?: number;
  objective_id: number;
  results?: Array<ObjectiveMatchResponse>;
  total?: number;
};

export type ObjectiveResponse = {
  agency_mentions?: Array<AgencyMentionResponse>;
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  drift_details?: (string | null);
  goal_id?: (number | null);
  id: number;
  measures?: Array<MeasureResponse>;
  number?: (string | null);
  plan_elements?: Array<StrategicPlanElementResponse>;
  review_flag?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder_relations?: Array<StakeholderRelationResponse>;
  title: string;
};

export type PaginatedResponse_AgencyResponse_ = {
  data?: Array<AgencyResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_DocumentResponse_ = {
  data?: Array<DocumentResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_GoalResponse_ = {
  data?: Array<GoalResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_MeasureListItemResponse_ = {
  data?: Array<MeasureListItemResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_ObjectiveListItemResponse_ = {
  data?: Array<ObjectiveListItemResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_PressReleaseListItem_ = {
  data?: Array<PressReleaseListItem>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PaginatedResponse_StrategicPlanElementResponse_ = {
  data?: Array<StrategicPlanElementResponse>;
  limit?: number;
  offset?: number;
  total?: number;
};

export type PlanAgencySummary = {
  abbreviation?: (string | null);
  agency_code?: (string | null);
  goal_count?: number;
  id: number;
  match_count?: number;
  name: string;
  objective_count?: number;
  source_key?: (string | null);
};

export type PlanElementStakeholderRelationResponse = {
  agency_label?: (string | null);
  document_id: number;
  evidence_text?: (string | null);
  goal_id?: (number | null);
  id: number;
  mention_text?: (string | null);
  objective_id?: (number | null);
  role?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder?: (StakeholderResponse | null);
  stakeholder_id: number;
  strategic_plan_element_id: number;
};

export type PlanGoalResponse = {
  agency_id?: (number | null);
  description?: (string | null);
  id: number;
  match_count?: number;
  objectives?: Array<PlanObjectiveResponse>;
  plan_id: number;
  scraped_at?: (string | null);
  slug: string;
  title: string;
};

export type PlanObjectiveResponse = {
  goal_id: number;
  id: number;
  match_count?: number;
  scraped_at?: (string | null);
  slug: string;
  title: string;
};

export type PlanResponse = {
  goals?: Array<PlanGoalResponse>;
  id: number;
  match_count?: number;
  scraped_at?: (string | null);
  slug: string;
  source_url: string;
  title: string;
};

export type PlanSummaryResponse = {
  agencies?: Array<PlanAgencySummary>;
  agency_count?: number;
  goal_count?: number;
  match_count?: number;
  objective_count?: number;
  plan_count?: number;
};

export type PressReleaseDetailResponse = {
  attempt_count?: number;
  body_text: string;
  id: number;
  last_seen_at?: (string | null);
  match_count?: number;
  matches?: Array<PressReleaseMatchAttempt>;
  nonmatch_count?: number;
  published_at?: (string | null);
  scraped_at?: (string | null);
  source?: (string | null);
  title: string;
  url: string;
};

export type PressReleaseListItem = {
  attempt_count?: number;
  id: number;
  last_seen_at?: (string | null);
  match_count?: number;
  nonmatch_count?: number;
  published_at?: (string | null);
  scraped_at?: (string | null);
  source?: (string | null);
  title: string;
  url: string;
};

export type PressReleaseMatchAttempt = {
  alignment_status?: (string | null);
  confidence?: (string | null);
  element_number?: (string | null);
  element_title?: (string | null);
  element_type?: (string | null);
  evidence_snippets?: Array<string>;
  geographies?: Array<WinImpactGeographyItem>;
  goal_id: number;
  goal_number?: (string | null);
  goal_title: string;
  id: number;
  key_stats?: Array<WinImpactKeyStatItem>;
  matched_at?: (string | null);
  model?: (string | null);
  objective_id: number;
  objective_number?: (string | null);
  objective_title: string;
  organization_mentions?: Array<WinImpactOrganizationMention>;
  populations?: Array<WinImpactPopulationItem>;
  rationale?: (string | null);
  scope_tag?: (string | null);
  status: string;
  strategic_plan_element_id?: (number | null);
  win_description?: (string | null);
  win_title?: (string | null);
};

export type PressReleaseSourceSummary = {
  attempt_count?: number;
  match_count?: number;
  nonmatch_count?: number;
  source: string;
  total?: number;
};

export type PressReleaseWinItem = {
  alignment_status?: (string | null);
  confidence?: (string | null);
  element_number?: (string | null);
  element_title?: (string | null);
  element_type?: (string | null);
  evidence_snippets?: Array<string>;
  geographies?: Array<WinImpactGeographyItem>;
  goal_id: number;
  goal_number?: (string | null);
  goal_title: string;
  id: number;
  key_stats?: Array<WinImpactKeyStatItem>;
  matched_at?: (string | null);
  model?: (string | null);
  objective_id: number;
  objective_number?: (string | null);
  objective_title: string;
  organization_mentions?: Array<WinImpactOrganizationMention>;
  populations?: Array<WinImpactPopulationItem>;
  press_release_id: number;
  press_release_published_at?: (string | null);
  press_release_title: string;
  press_release_url: string;
  rationale?: (string | null);
  scope_tag?: (string | null);
  strategic_plan_element_id?: (number | null);
  win_description?: (string | null);
  win_title?: (string | null);
};

export type PressReleaseWinsResponse = {
  no_match_release_count?: number;
  wins?: Array<PressReleaseWinItem>;
};

export type QaFindingResponse = {
  category?: (string | null);
  evidence?: (string | null);
  issue: string;
  recommendation?: (string | null);
  retryable?: (boolean | null);
  severity: string;
  suggested_action?: (string | null);
  suggested_repair_stage?: (string | null);
  target_number?: (string | null);
  target_title?: (string | null);
  target_type?: (string | null);
};

export type ReportMeasureFactResponse = {
  actual_value?: (string | null);
  actual_year?: (string | null);
  agency_id?: (number | null);
  baseline_value?: (string | null);
  baseline_year?: (string | null);
  document_id: number;
  goal_title?: (string | null);
  id: number;
  link_confidence?: (string | null);
  link_method?: (string | null);
  link_status?: (string | null);
  linked_objective_id?: (number | null);
  measure_name: string;
  objective_number?: (string | null);
  objective_title?: (string | null);
  source?: (string | null);
  source_page?: (number | null);
  target_value?: (string | null);
  target_year?: (string | null);
  trend?: (string | null);
  unit?: (string | null);
};

export type SearchAgencyBreakdown = {
  agency_abbreviation?: (string | null);
  agency_id: number;
  agency_name: string;
  element_count?: number;
  goal_count?: number;
  is_cfo_act_agency?: boolean;
  measure_count?: number;
  objective_count?: number;
  plan_count?: number;
  question_count?: number;
};

export type SearchCatalogCounts = {
  agencies?: number;
  excerpts?: number;
  goals?: number;
  measures?: number;
  objectives?: number;
  plans?: number;
  questions?: number;
};

export type SearchCatalogGroup = {
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  document_id: number;
  document_title: string;
  entity_type: "document" | "goal" | "objective" | "measure" | "plan_element";
  excerpt_count?: number;
  excerpts?: Array<SearchResultItem>;
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  fiscal_year?: (string | null);
  has_more?: boolean;
  id: number;
  kind: "plan" | "goal" | "objective" | "measure" | "question";
  number?: (string | null);
  profile_href: string;
  title: string;
};

export type SearchCatalogResponse = {
  agencies?: Array<SearchAgencyBreakdown>;
  counts?: SearchCatalogCounts;
  groups?: Array<SearchCatalogGroup>;
  plans?: Array<SearchPlanBreakdown>;
  query: string;
  total_excerpts?: number;
  total_groups?: number;
};

export type SearchCounts = {
  agencies?: number;
  excerpts?: number;
  goals?: number;
  measures?: number;
  objectives?: number;
  plans?: number;
};

export type SearchGroupExcerptsResponse = {
  entity_type: "document" | "goal" | "objective" | "measure" | "plan_element";
  group_id: number;
  group_kind: "plan" | "goal" | "objective" | "measure" | "question";
  query: string;
  results?: Array<SearchResultItem>;
  total?: number;
};

export type SearchPlanBreakdown = {
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  document_id: number;
  document_title: string;
  excerpt_count?: number;
};

export type SearchResponse = {
  counts?: SearchCounts;
  plans?: Array<SearchPlanBreakdown>;
  query: string;
  results?: Array<SearchResultItem>;
  total?: number;
};

export type SearchResultItem = {
  agency_abbreviation?: (string | null);
  agency_code?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  description?: (string | null);
  document_id?: (number | null);
  document_title?: (string | null);
  element_label?: (string | null);
  element_type?: (string | null);
  excerpt?: (string | null);
  goal_id?: (number | null);
  goal_number?: (string | null);
  id: number;
  matched_field?: (string | null);
  name?: (string | null);
  objective_id?: (number | null);
  objective_number?: (string | null);
  parent_goal?: (string | null);
  parent_objective?: (string | null);
  profile_href?: (string | null);
  source_page?: (number | null);
  title?: (string | null);
  type: string;
};

export type StakeholderChildRef = {
  abbreviation?: (string | null);
  id: number;
  name: string;
};

export type StakeholderRelationResponse = {
  agency_label?: (string | null);
  contribution?: (string | null);
  document_id: number;
  evidence_text?: (string | null);
  goal_id?: (number | null);
  id: number;
  mention_text?: (string | null);
  objective_id?: (number | null);
  role?: (string | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder?: (StakeholderResponse | null);
  stakeholder_id: number;
};

export type StakeholderResponse = {
  abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_name?: (string | null);
  children?: Array<StakeholderChildRef>;
  description?: (string | null);
  id: number;
  inferred_fields?: (string | null);
  name: string;
  parent_name?: (string | null);
  parent_stakeholder_id?: (number | null);
  source?: (string | null);
  stakeholder_type?: (string | null);
};

export type StoredCitationResponse = {
  page?: (number | null);
  source?: (string | null);
  text?: (string | null);
};

export type StrategicPlanElementDetailResponse = {
  agency_abbreviation?: (string | null);
  agency_id?: (number | null);
  agency_label?: (string | null);
  agency_name?: (string | null);
  attached_goals?: Array<GoalResponse>;
  category?: (string | null);
  children?: Array<StrategicPlanElementResponse>;
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  document_id: number;
  document_title?: (string | null);
  document_type?: (string | null);
  element_type: string;
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  fiscal_year?: (string | null);
  goal_id?: (number | null);
  goal_number?: (string | null);
  goal_title?: (string | null);
  id: number;
  inferred_fields?: (string | null);
  initiative_type?: (string | null);
  measures?: Array<MeasureResponse>;
  number?: (string | null);
  objective_id?: (number | null);
  objective_number?: (string | null);
  objective_title?: (string | null);
  parent_element_id?: (number | null);
  pinned?: (boolean | null);
  plan_type?: (string | null);
  review_status?: (string | null);
  sequence?: (number | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder_relations?: Array<PlanElementStakeholderRelationResponse>;
  tags?: (string | null);
  text_value?: (string | null);
  title?: (string | null);
};

export type StrategicPlanElementResponse = {
  agency_label?: (string | null);
  category?: (string | null);
  children?: Array<StrategicPlanElementResponse>;
  description?: (string | null);
  description_source_confidence?: (string | null);
  description_source_heading?: (string | null);
  description_source_highlight_text?: (string | null);
  description_source_match_method?: (string | null);
  description_source_page?: (number | null);
  description_source_text?: (string | null);
  document_id: number;
  element_type: string;
  fiscal_period_end?: (string | null);
  fiscal_period_start?: (string | null);
  goal_id?: (number | null);
  id: number;
  inferred_fields?: (string | null);
  initiative_type?: (string | null);
  measures?: Array<MeasureResponse>;
  number?: (string | null);
  objective_id?: (number | null);
  parent_element_id?: (number | null);
  pinned?: (boolean | null);
  review_status?: (string | null);
  sequence?: (number | null);
  source?: (string | null);
  source_confidence?: (string | null);
  source_heading?: (string | null);
  source_highlight_text?: (string | null);
  source_match_method?: (string | null);
  source_page?: (number | null);
  source_text?: (string | null);
  stakeholder_relations?: Array<PlanElementStakeholderRelationResponse>;
  tags?: (string | null);
  text_value?: (string | null);
  title?: (string | null);
};

export type StrategyConnectionAnchorResponse = {
  id: number;
  number?: (string | null);
  title: string;
};

export type StrategyConnectionDetailResponse = {
  adjudication?: Record<string, unknown>;
  analysis?: Array<string>;
  anchor_goal: StrategyConnectionAnchorResponse;
  anchor_objective: StrategyConnectionAnchorResponse;
  confidence?: (string | null);
  connection_key: string;
  connection_type: string;
  evidence?: Array<StrategyConnectionEvidenceResponse>;
  generation_mode: string;
  id: number;
  model: string;
  opportunities?: Array<string>;
  potential_actions?: Array<string>;
  prompt_version?: (string | null);
  provider: string;
  published_at: string;
  rationale: string;
  reviewer_mode: string;
  reviewer_model: string;
  reviewer_outputs?: Array<unknown>;
  reviewer_provider: string;
  run_id: number;
  scores?: Record<string, unknown>;
  scoring_version?: (string | null);
  source: StrategyConnectionSourceResponse;
  source_plan?: (StrategyConnectionSourcePlanResponse | null);
  source_type: string;
  summary: string;
  target: StrategyConnectionTargetResponse;
};

export type StrategyConnectionEvidenceResponse = {
  document_id?: (number | null);
  document_title?: (string | null);
  entity_id: number;
  entity_number?: (string | null);
  entity_title: string;
  entity_type: string;
  field_label?: (string | null);
  id: number;
  profile_href: string;
  quote: string;
  side: string;
  source_field: string;
  source_page?: (number | null);
  source_url?: (string | null);
};

export type StrategyConnectionListItemResponse = {
  anchor_goal: StrategyConnectionAnchorResponse;
  anchor_objective: StrategyConnectionAnchorResponse;
  confidence?: (string | null);
  connection_key: string;
  connection_type: string;
  id: number;
  source: StrategyConnectionSourceResponse;
  source_plan?: (StrategyConnectionSourcePlanResponse | null);
  source_type: string;
  summary: string;
  target: StrategyConnectionTargetResponse;
};

export type StrategyConnectionRunResponse = {
  generation_mode: string;
  id: number;
  model: string;
  prompt_version?: (string | null);
  provider: string;
  published_at: string;
  reviewer_mode: string;
  reviewer_model: string;
  reviewer_provider: string;
  scoring_version?: (string | null);
  source_type: string;
};

export type StrategyConnectionSourcePlanResponse = {
  agency_abbreviation?: (string | null);
  agency_name: string;
  id: number;
  title: string;
};

export type StrategyConnectionSourceResponse = {
  abbreviation?: (string | null);
  external_id?: (string | null);
  key: string;
  label: string;
  organization_name: string;
  title: string;
  type: string;
  url?: (string | null);
};

export type StrategyConnectionTargetResponse = {
  id: number;
  number?: (string | null);
  profile_href: string;
  title: string;
  type: string;
};

export type StrategyConnectionsResponse = {
  available: boolean;
  connections?: Array<StrategyConnectionListItemResponse>;
  document_id: number;
  generation_mode?: (string | null);
  model?: (string | null);
  prompt_version?: (string | null);
  provider?: (string | null);
  published_at?: (string | null);
  reviewer_mode?: (string | null);
  reviewer_model?: (string | null);
  reviewer_provider?: (string | null);
  run_id?: (number | null);
  runs?: Array<StrategyConnectionRunResponse>;
  scoring_version?: (string | null);
  source_types?: Array<string>;
  total?: number;
};

export type ThemeAgency = {
  abbreviation?: (string | null);
  agency_code?: (string | null);
  goals?: Array<ThemeGoal>;
  id: number;
  name: string;
};

export type ThemeDetailResponse = {
  agencies?: Array<ThemeAgency>;
  theme: string;
  total_agencies?: number;
  total_goals?: number;
};

export type ThemeGoal = {
  id: number;
  measures_declining?: number;
  measures_improving?: number;
  number?: (string | null);
  title: string;
};

export type ThemeSummary = {
  agencies?: Array<string>;
  goal_count: number;
  theme: string;
};

export type WinImpactGeographyItem = {
  confidence?: (string | null);
  geography: string;
  id: number;
};

export type WinImpactKeyStatItem = {
  confidence?: (string | null);
  id: number;
  stat: string;
};

export type WinImpactMatchResponse = {
  confidence?: (string | null);
  evidence_snippets?: Array<string>;
  geographies?: Array<WinImpactGeographyItem>;
  goal_id?: (number | null);
  id: number;
  key_stats?: Array<WinImpactKeyStatItem>;
  matched_at?: (string | null);
  model?: (string | null);
  objective_id?: (number | null);
  organization_mentions?: Array<WinImpactOrganizationMention>;
  populations?: Array<WinImpactPopulationItem>;
  press_release_id: number;
  rationale?: (string | null);
  scope_tag?: (string | null);
  scope_tag_id?: (number | null);
  status: string;
};

export type WinImpactOrganizationMention = {
  agency_abbreviation?: (string | null);
  agency_id: number;
  agency_name?: (string | null);
  confidence?: (string | null);
  evidence_text?: (string | null);
  id: number;
  match_method?: (string | null);
  mention_role?: (string | null);
  mention_text: string;
  press_release_id: number;
  relationship_summary?: (string | null);
  source_page?: (number | null);
};

export type WinImpactPopulationItem = {
  confidence?: (string | null);
  id: number;
  population: string;
};

export interface ApiOperationResponses {
  "download_document_connections_csv_api_documents__document_id__connections_csv_get": unknown;
  "get_agency_profile_api_agencies__agency_id__profile_get": AgencyProfileResponse;
  "get_connection_detail_api_connections__connection_key__get": StrategyConnectionDetailResponse;
  "get_document_api_documents__document_id__get": DocumentResponse;
  "get_extracted_data_api_extraction__document_id__get": Array<GoalResponse>;
  "get_extraction_status_api_extraction_status__document_id__get": ExtractionStatus;
  "get_goal_api_goals__goal_id__get": GoalResponse;
  "get_goal_objective_match_counts_api_goals__goal_id__objective_match_counts_get": GoalObjectiveMatchCountsResponse;
  "get_measure_api_measures__measure_id__get": MeasureListItemResponse;
  "get_objective_api_objectives__objective_id__get": ObjectiveDetailResponse;
  "get_objective_matches_api_objectives__objective_id__matches_get": ObjectiveMatchesResponse;
  "get_plan_element_api_plan_elements__element_id__get": StrategicPlanElementDetailResponse;
  "get_plan_summary_api_plans_summary_get": PlanSummaryResponse;
  "get_press_release_api_press_releases__press_release_id__get": PressReleaseDetailResponse;
  "get_report_measure_facts_api_report_measures__document_id__get": Array<ReportMeasureFactResponse>;
  "get_theme_detail_api_themes__tag__get": ThemeDetailResponse;
  "get_themes_api_themes_get": Array<ThemeSummary>;
  "list_agencies_api_agencies_get": PaginatedResponse_AgencyResponse_;
  "list_document_connections_api_documents__document_id__connections_get": StrategyConnectionsResponse;
  "list_documents_api_documents_get": PaginatedResponse_DocumentResponse_;
  "list_goals_api_goals_get": PaginatedResponse_GoalResponse_;
  "list_measures_api_measures_get": PaginatedResponse_MeasureListItemResponse_;
  "list_objectives_api_objectives_get": PaginatedResponse_ObjectiveListItemResponse_;
  "list_plan_elements_api_plan_elements_get": PaginatedResponse_StrategicPlanElementResponse_;
  "list_plans_api_plans_get": Array<PlanResponse>;
  "list_press_release_sources_api_press_releases_sources_get": Array<PressReleaseSourceSummary>;
  "list_press_release_wins_api_press_releases_wins_get": PressReleaseWinsResponse;
  "list_press_releases_api_press_releases_get": PaginatedResponse_PressReleaseListItem_;
  "list_win_impact_matches_api_win_impact_get": Array<WinImpactMatchResponse>;
  "review_single_document_api_evaluation__document_id__review_get": EvaluationReviewResponse;
  "search_api_search_get": SearchResponse;
  "search_catalog_api_search_catalog_get": SearchCatalogResponse;
  "search_group_excerpts_api_search_catalog__group_kind___group_id__excerpts_get": SearchGroupExcerptsResponse;
  "serve_pdf_api_documents__document_id__pdf_get": unknown;
}

export type ApiOperationId = keyof ApiOperationResponses;
export type ApiSuccessResponse<Operation extends ApiOperationId> =
  ApiOperationResponses[Operation];
