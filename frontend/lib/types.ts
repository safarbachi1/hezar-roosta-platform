export type Sector = "agriculture" | "livestock" | "fisheries" | "tourism";

export type ProjectStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "in_progress"
  | "paused"
  | "revision_requested"
  | "completed";

export type Classification = "public" | "internal" | "confidential";

export interface ApiMeta {
  page?: number;
  per_page?: number;
  total?: number;
  is_demo?: boolean;
  total_weight_pct?: number;
  recalculated_villages?: number;
  unread_count?: number;
  villages_count?: number;
  projects_count?: number;
  financials_included?: boolean;
  chain_integrity?: {
    valid: boolean;
    checked_records?: number;
    checked_rows?: number;
    broken_at_id?: number | null;
  };
  [key: string]: unknown;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[] | unknown>;
  };
}

export interface User {
  id: number;
  name: string;
  username: string;
  email: string;
  phone?: string | null;
  national_id?: string | null;
  education?: string | null;
  province_name?: string | null;
  county_name?: string | null;
  village_name?: string | null;
  mfa_enabled: boolean;
  is_active?: boolean;
  is_demo: boolean;
  last_login_at?: string | null;
  role_assignments?: RoleAssignment[];
}

export interface AbacScope {
  holding_wide: boolean;
  roles: string[];
  permissions: string[];
  company_ids: number[];
  province_ids: number[];
  village_ids: number[];
  project_ids: number[];
}

export interface RoleAssignment {
  id: number;
  role?: string | Role;
  role_display_name?: string;
  company_id?: number | null;
  company_name?: string | null;
  company?: Organization | null;
  province_id?: number | null;
  province_name?: string | null;
  province?: Province | null;
  village_id?: number | null;
  village?: { id: number; name: string; code: string } | null;
  project_id?: number | null;
  project?: { id: number; code: string; title: string } | null;
  delegated_by?: number | null;
  delegation_reason?: string | null;
  valid_from?: string | null;
  valid_until?: string | null;
  is_active?: boolean;
}

export interface LoginResult {
  mfa_required: boolean;
  challenge_token?: string;
  channel?: string;
  expires_in_seconds?: number;
  token: string | null;
  token_type?: string;
  user: User;
  roles: string[];
  scopes: AbacScope;
}

export interface MeResult {
  user: User;
  roles: string[];
  scopes: AbacScope;
  assignments: RoleAssignment[];
}

export interface Organization {
  id: number;
  name: string;
  slug: string;
  type: "holding" | "subsidiary";
  sector: string;
  parent_id?: number | null;
  national_id?: string | null;
  description?: string | null;
  is_active: boolean;
  is_demo: boolean;
}

export interface County {
  id: number;
  province_id: number;
  name: string;
  code: string;
}

export interface Province {
  id: number;
  name: string;
  code: string;
  center_lat?: number;
  center_lng?: number;
  counties?: County[];
}

export interface Permission {
  id: number;
  name: string;
  module: string;
  description?: string | null;
}

export interface Role {
  id: number;
  name: string;
  display_name: string;
  description?: string | null;
  is_system: boolean;
  permissions?: Permission[];
}

export interface AuditLog {
  id: number;
  user_id?: number | null;
  user?: { id: number; name: string; username: string; email: string } | null;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  ip_address?: string | null;
  method?: string | null;
  path?: string | null;
  status_code?: number | null;
  metadata?: Record<string, unknown> | null;
  prev_hash?: string | null;
  row_hash?: string | null;
  created_at: string;
}

export interface VillageReview {
  id: number;
  village_id: number;
  user_id: number;
  user?: { id: number; name: string; username: string };
  reviewer_role: "provincial_rep" | "village_lead" | "expert";
  rating: number;
  comment: string;
  recommendation: "approve" | "conditional" | "reject";
  is_demo: boolean;
  created_at: string;
}

export interface Village {
  id: number;
  province_id: number;
  county_id?: number | null;
  province?: Province;
  county?: County;
  name: string;
  code: string;
  lat: number;
  lng: number;
  population: number;
  active_workforce: number;
  water_status: "abundant" | "moderate" | "scarce" | "critical";
  water_score: number;
  infrastructure_score: number;
  agriculture_capacity: number;
  livestock_capacity: number;
  fisheries_capacity: number;
  tourism_capacity: number;
  market_access: number;
  social_readiness: number;
  environmental_limits?: Record<string, unknown> | null;
  composite_score: number;
  selection_status: "candidate" | "shortlisted" | "selected" | "rejected";
  workflow_stage?: string;
  assigned_kamarbasteh_id?: number | null;
  target_company_id?: number | null;
  assigned_kamarbasteh?: { id: number; name: string; email?: string } | null;
  target_company?: { id: number; name: string; sector?: Sector } | null;
  general_human_score?: number | null;
  general_ai_score?: number | null;
  special_human_score?: number | null;
  special_ai_score?: number | null;
  primary_sector: Sector;
  data_source?: string | null;
  recorded_at?: string | null;
  recorded_by?: number | null;
  measurement_unit?: string | null;
  geo_scope?: string | null;
  classification?: Classification;
  validation_status?: "draft" | "verified" | "audited";
  is_demo: boolean;
  reviews?: VillageReview[];
}

export interface ScoringCriterion {
  id: number;
  key: string;
  label: string;
  weight_pct: number;
  formula_type: "linear" | "threshold" | "max_sector";
  formula_params?: Record<string, unknown> | null;
  is_active: boolean;
  is_demo?: boolean;
}

export interface ProjectMilestone {
  id: number;
  project_id: number;
  title: string;
  description?: string | null;
  weight_pct: number;
  target_date?: string | null;
  completed_at?: string | null;
  status: "pending" | "in_progress" | "completed" | "delayed";
  progress_pct: number;
  record_version: number;
  is_demo: boolean;
}

export interface ProjectReport {
  id: number;
  project_id: number;
  milestone_id?: number | null;
  submitted_by: number;
  submitter?: { id: number; name: string; username: string };
  report_type: "daily" | "periodic" | "milestone" | "final";
  summary: string;
  physical_progress: number;
  financial_spent: number;
  gps_lat?: number | null;
  gps_lng?: number | null;
  attachments?: string[] | null;
  inspection_status: "pending" | "approved" | "rejected" | "discrepancy" | "revision_requested";
  inspector_id?: number | null;
  inspector?: { id: number; name: string; username: string } | null;
  inspector_notes?: string | null;
  inspected_at?: string | null;
  recorded_at?: string | null;
  is_demo: boolean;
}

export interface ProjectDiscrepancy {
  id: number;
  project_id: number;
  report_id?: number | null;
  reported_by: number;
  assignee_id: number;
  assignee?: { id: number; name: string; username: string };
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "verified";
  due_date: string;
  resolution_notes?: string | null;
  resolved_at?: string | null;
  is_demo: boolean;
}

export interface ProjectAiEvaluation {
  id: number;
  project_id: number;
  version: number;
  score: number;
  confidence: number;
  suitability_breakdown?: Record<string, number>;
  strengths?: string[];
  weaknesses?: string[];
  risks?: string[];
  recommendations?: string[];
  sources?: Array<Record<string, unknown>>;
  uncertainty_warning?: string | null;
  requested_by?: number | null;
  created_at?: string;
  is_demo: boolean;
}

export interface ProjectStatusHistory {
  id: number;
  project_id: number;
  from_status?: string | null;
  to_status: string;
  action: string;
  actor_id?: number | null;
  actor?: { id: number; name: string; username: string } | null;
  reason?: string | null;
  created_at: string;
}

export interface Project {
  id: number;
  company_id: number;
  village_id: number;
  company?: Organization;
  village?: Village;
  sector: Sector;
  code: string;
  title: string;
  objectives: string;
  budget_rial?: number;
  spent_rial?: number;
  start_date?: string | null;
  end_date?: string | null;
  manager_id?: number | null;
  executor_id?: number | null;
  supervisor_id?: number | null;
  status: ProjectStatus;
  progress_pct: number;
  requires_holding_approval: boolean;
  record_version: number;
  classification: Classification;
  data_source?: string | null;
  recorded_at?: string | null;
  validation_status?: string | null;
  is_demo: boolean;
  milestones?: ProjectMilestone[];
  reports?: ProjectReport[];
  discrepancies?: ProjectDiscrepancy[];
  ai_evaluations?: ProjectAiEvaluation[];
  status_histories?: ProjectStatusHistory[];
}

export interface EffectivenessBaseline {
  id: number;
  project_id: number;
  baseline_income_rial: number;
  baseline_jobs: number;
  baseline_output_qty: number;
  output_unit: string;
  baseline_notes?: string | null;
  recorded_at?: string | null;
  is_demo: boolean;
}

export interface EffectivenessEvaluation {
  id: number;
  project_id: number;
  outputs_summary: string;
  income_before: number;
  income_after: number;
  jobs_created: number;
  continuity_months: number;
  continuity_score: number;
  external_dependency_pct: number;
  stakeholder_feedback_score: number;
  self_reliance_verdict: "self_reliant" | "transitioning" | "dependent";
  evaluated_by: number;
  evaluator?: { id: number; name: string; username: string };
  evaluated_at?: string | null;
  notes?: string | null;
  is_demo: boolean;
}

export interface ProjectEffectivenessResponse {
  project_id: number;
  project_title: string;
  baseline: EffectivenessBaseline | null;
  evaluations: EffectivenessEvaluation[];
  computed_metrics: {
    latest_income_growth_pct: number | null;
    latest_self_reliance_verdict: string | null;
    latest_external_dependency_pct: number | null;
    latest_jobs_created: number | null;
  };
}

export interface EffectivenessSummary {
  total_projects: number;
  evaluated_projects: number;
  total_jobs_created: number;
  avg_income_growth_pct: number;
  avg_external_dependency_pct: number;
  self_reliant_count: number;
  by_verdict: Record<string, number>;
}

export interface TicketMessage {
  id: number;
  ticket_id: number;
  sender_id: number;
  sender?: { id: number; name: string; username: string };
  body: string;
  is_internal: boolean;
  created_at: string;
  is_demo: boolean;
}

export interface Ticket {
  id: number;
  ticket_code: string;
  created_by: number;
  creator?: { id: number; name: string; username: string };
  company_id?: number | null;
  company?: Organization | null;
  province_id?: number | null;
  project_id?: number | null;
  assignee_id?: number | null;
  assignee?: { id: number; name: string; username: string } | null;
  category: "technical" | "financial" | "governance" | "field" | "complaint";
  priority: "urgent" | "normal" | "suggestion";
  subject: string;
  description: string;
  status: "open" | "assigned" | "in_progress" | "resolved" | "closed";
  sla_deadline?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;
  messages?: TicketMessage[];
  created_at: string;
  is_demo: boolean;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  type: string;
  title: string;
  body: string;
  entity_type?: string | null;
  entity_id?: string | null;
  sla_deadline?: string | null;
  status: "unread" | "read";
  read_at?: string | null;
  created_at: string;
  is_demo: boolean;
}

export interface SlaMetrics {
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  overdue_tickets: number;
  on_time_rate_pct: number;
  avg_resolution_hours: number;
}

export interface SyncConflict {
  id: number;
  user_id: number;
  user?: { id: number; name: string; username: string };
  client_uuid: string;
  entity_type: string;
  entity_id: number;
  expected_version: number;
  actual_version: number;
  client_payload: Record<string, unknown>;
  server_snapshot: Record<string, unknown>;
  status: "pending" | "accepted_client" | "kept_server" | "merged";
  resolved_by?: number | null;
  resolved_at?: string | null;
  resolution_notes?: string | null;
  created_at: string;
  is_demo: boolean;
}

export interface DashboardData {
  roles: string[];
  villages_count: number;
  selected_villages_count: number;
  projects_count: number;
  projects_by_status: Record<string, number>;
  projects_by_sector: Record<string, number>;
  avg_progress_pct: number;
  open_discrepancies_count: number;
  open_tickets_count: number;
  total_budget_rial?: number;
  total_spent_rial?: number;
}

export interface GeoFeatureProperties {
  layer: "village" | "project";
  entity_id?: number;
  id?: number;
  code?: string;
  name?: string;
  title?: string;
  province_id?: number;
  province_name?: string;
  county_name?: string;
  primary_sector?: Sector;
  sector?: Sector;
  composite_score?: number;
  selection_status?: string;
  population?: number;
  water_status?: string;
  status?: ProjectStatus;
  progress_pct?: number;
  company_id?: number;
  company_name?: string;
  village_id?: number;
  village_name?: string;
  manager_name?: string | null;
  executor_name?: string | null;
  supervisor_name?: string | null;
  village_leads?: string[];
  involved_companies?: string[];
  budget_rial?: number;
  spent_rial?: number;
  is_demo?: boolean;
}

export interface GeoFeature {
  type: "Feature";
  id?: string;
  geometry: {
    type: "Point";
    coordinates: [number, number]; // [lng, lat]
  };
  properties: GeoFeatureProperties;
}

export interface GeoZoneProperties {
  layer: "province_zone";
  province_id: number;
  province_code: string;
  province_name: string;
  villages_count: number;
  projects_count: number;
  avg_progress_pct: number;
}

export interface GeoZoneFeature {
  type: "Feature";
  id?: string;
  geometry: {
    type: "Polygon";
    coordinates: number[][][];
  };
  properties: GeoZoneProperties;
}

export interface GeoFeatureCollection {
  type: "FeatureCollection";
  features: GeoFeature[];
  zones?: GeoZoneFeature[];
}

export interface PublicOverview {
  total_villages: number;
  selected_villages: number;
  total_public_projects: number;
  completed_projects: number;
  in_progress_projects: number;
  provinces_covered: number;
  sectors_summary: Record<string, number>;
  demo_notice?: string;
  is_demo: boolean;
}

export interface PublicVillage {
  id: number;
  code: string;
  name: string;
  province_id?: number | null;
  province_name?: string | null;
  county_name?: string | null;
  lat: number;
  lng: number;
  primary_sector: Sector;
  selection_status: string;
  workflow_stage?: string | null;
  target_company_name?: string | null;
  general_human_score?: number | null;
  special_human_score?: number | null;
  public_elements_count?: number | null;
  composite_score: number;
  population?: number | null;
  active_workforce?: number | null;
  water_status?: string | null;
  water_score?: number | null;
  infrastructure_score?: number | null;
  agriculture_capacity?: number | null;
  livestock_capacity?: number | null;
  fisheries_capacity?: number | null;
  tourism_capacity?: number | null;
  market_access?: number | null;
  social_readiness?: number | null;
  is_demo: boolean;
}

export interface PublicProject {
  id: number;
  code: string;
  title: string;
  objectives: string;
  sector: Sector;
  status: ProjectStatus;
  progress_pct: number;
  company_name?: string | null;
  village_id: number;
  village_name?: string | null;
  province_id?: number | null;
  province_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  is_demo: boolean;
}

export interface ActiveSession {
  id: number;
  user_id: number;
  user_name: string;
  user_email?: string | null;
  roles: string[];
  token_name: string;
  abilities?: string[];
  last_used_at?: string | null;
  created_at?: string | null;
  expires_at?: string | null;
  is_current: boolean;
}

export interface SecuritySummary {
  active_sessions_count: number;
  active_users_count: number;
  total_users_count: number;
  mfa_enabled_users: number;
  mfa_coverage_pct: number;
  failed_logins_24h: number;
  scope_denied_7d: number;
  chain_integrity: {
    valid: boolean;
    checked_records: number;
    broken_at_id?: number | null;
  };
  recent_security_events: AuditLog[];
}

export interface InternalMessage {
  id: number;
  sender_id: number;
  sender?: { id: number; name: string; username: string; email: string } | null;
  recipient_id?: number | null;
  recipient?: { id: number; name: string; username: string; email: string } | null;
  organization_id?: number | null;
  organization?: { id: number; name: string } | null;
  target_role?: string | null;
  village_id?: number | null;
  village?: { id: number; name: string } | null;
  project_id?: number | null;
  project?: { id: number; code: string; title: string } | null;
  parent_id?: number | null;
  subject: string;
  body: string;
  priority: "normal" | "high" | "urgent";
  is_broadcast: boolean;
  read_at?: string | null;
  created_at: string;
  is_demo: boolean;
}

export interface FeedbackTracking {
  tracking_code: string;
  category: string;
  status: string;
  village_name?: string | null;
  project_title?: string | null;
  assigned_company?: string | null;
  public_response?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AiQueryResult {
  answer: string;
  sources: Array<Record<string, unknown>>;
  confidence: number;
  reasons: string[];
  uncertainty_warning?: string;
  blocked?: boolean;
  fallback_used?: boolean;
  analytics?: {
    total_projects: number;
    avg_progress_pct: number;
    completed_count: number;
    in_progress_count: number;
    delayed_count: number;
    status_counts?: Record<string, number>;
    sector_counts?: Record<string, number>;
    delayed_projects?: Array<{
      id: number;
      code: string;
      title: string;
      status: string;
      progress_pct: number;
      village?: string | null;
      company?: string | null;
    }>;
  };
}

export interface AnomalyScanResult {
  scanned_reports: number;
  anomalies_count: number;
  anomalies: Array<{
    report_id: number;
    project_id: number;
    type: string;
    severity: string;
    reason: string;
  }>;
  sources: Array<Record<string, unknown>>;
  confidence: number;
  reasons: string[];
  uncertainty_warning: string;
}

export interface GisDensityRow {
  province_id: number;
  province_name: string;
  center_lat: number;
  center_lng: number;
  villages_count: number;
  avg_composite_score: number;
  projects_count: number;
  sectors: Record<Sector, number>;
}

export interface GisProvinceCompare {
  province_a: {
    province_id: number;
    province_name: string;
    villages_count: number;
    selected_villages: number;
    avg_composite_score: number;
    total_population: number;
    projects_count: number;
    avg_project_progress: number;
    projects_by_sector: Record<string, number>;
  };
  province_b: {
    province_id: number;
    province_name: string;
    villages_count: number;
    selected_villages: number;
    avg_composite_score: number;
    total_population: number;
    projects_count: number;
    avg_project_progress: number;
    projects_by_sector: Record<string, number>;
  };
}

export interface GeoDivision {
  id: number;
  source_id?: string | null;
  name: string;
  code?: string | null;
  division_type: number;
  parent_id?: number | null;
  lat?: number | null;
  lng?: number | null;
}

export interface IntegrationsConfig {
  sms_provider: "kavenegar" | "melipayamak";
  kavenegar: {
    enabled: boolean;
    api_key?: string;
    sender_line?: string;
    otp_template?: string;
  };
  melipayamak: {
    enabled: boolean;
    username?: string;
    password?: string;
    api_key?: string;
    sender_line?: string;
    otp_body_id?: string;
  };
  openai: {
    enabled: boolean;
    api_key?: string;
    model?: string;
    base_url?: string;
  };
  available_ai_models?: Array<{
    id: string;
    label: string;
    provider?: string;
  }>;
}

export interface RegistrationFieldConfig {
  key: "national_id" | "email" | "education" | "location" | string;
  label: string;
  enabled: boolean;
  required: boolean;
}


export type VillageWorkflowStage =
  | "provincial_nominated"
  | "assigned_to_kamarbasteh"
  | "general_profile_submitted"
  | "company_min_approved"
  | "special_profile_submitted"
  | "final_approved"
  | "in_operations"
  | "rejected";

export interface CompanyIndicator {
  id: number;
  organization_id?: number | null;
  organization?: { id: number; name: string; sector?: Sector } | null;
  sector: Sector;
  stage: "general" | "special";
  code: string;
  title: string;
  description?: string | null;
  max_score: number;
  unit: string;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface VillageIndicatorScoreRow {
  indicator_id: number;
  code?: string;
  title: string;
  max_score: number;
  human_score: number;
  ai_score?: number;
  note?: string;
  reason?: string;
}

export interface VillageProfile {
  id: number;
  village_id: number;
  organization_id?: number | null;
  profile_type: "general" | "special";
  filled_by?: number | null;
  filler?: { id: number; name: string } | null;
  village_expert_name?: string | null;
  village_expert_role?: string | null;
  indicator_scores: VillageIndicatorScoreRow[];
  details_json?: Record<string, unknown> | null;
  human_total_score: number;
  ai_total_score?: number | null;
  ai_summary?: string | null;
  status: "draft" | "submitted" | "approved" | "revision_requested";
  reviewed_by?: number | null;
  reviewer?: { id: number; name: string } | null;
  review_note?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
}

export interface VillageElementType {
  id: number;
  organization_id?: number | null;
  organization?: { id: number; name: string } | null;
  sector: Sector;
  key: string;
  title: string;
  unit_label: string;
  is_active: boolean;
}

export interface VillageElement {
  id: number;
  village_id: number;
  element_type_id: number;
  element_type?: VillageElementType | null;
  organization_id?: number | null;
  introduced_by?: number | null;
  introducer?: { id: number; name: string } | null;
  approver?: { id: number; name: string } | null;
  title: string;
  beneficiary_name?: string | null;
  beneficiary_national_code?: string | null;
  beneficiary_phone?: string | null;
  support_type: "facility" | "service" | "grant" | "training" | "equipment";
  requested_amount: number;
  approved_amount: number;
  quantity: number;
  status: "introduced" | "under_review" | "approved" | "funded" | "active" | "rejected";
  attributes_json?: Record<string, unknown> | null;
  notes?: string | null;
  approved_at?: string | null;
}


export interface InvestmentOpportunity {
  id: number;
  code: string;
  title: string;
  sector: Sector;
  summary: string;
  description?: string | null;
  required_capital: number;
  min_investment: number;
  raised_capital: number;
  funding_progress_pct?: number;
  expected_roi_pct?: number | null;
  payback_months?: number | null;
  risk_level: "low" | "medium" | "high";
  ai_generated: boolean;
  ai_confidence_score?: number | null;
  ai_analysis_json?: {
    strengths?: string[];
    risks?: string[];
    data_sources?: string[];
    recommendation?: string;
  } | null;
  cover_image_url?: string | null;
  status?: "draft" | "pending_review" | "published" | "funded" | "closed";
  is_featured: boolean;
  company_name?: string | null;
  organization_id?: number | null;
  organization?: { id: number; name: string; sector?: Sector } | null;
  village_id: number;
  village_name?: string | null;
  province_id?: number | null;
  province_name?: string | null;
  county_name?: string | null;
  lat?: number | null;
  lng?: number | null;
  village?: {
    id: number;
    name: string;
    province_id?: number;
    province?: { id: number; name: string };
    composite_score?: number;
  } | null;
  inquiries_count?: number;
  new_inquiries_count?: number;
  published_at?: string | null;
  is_demo?: boolean;
}

export interface InvestmentInquiry {
  id: number;
  opportunity_id: number;
  opportunity?: { id: number; code: string; title: string; sector?: Sector; village?: { id: number; name: string } } | null;
  tracking_code: string;
  full_name: string;
  phone: string;
  email?: string | null;
  company_or_org?: string | null;
  estimated_budget: number;
  inquiry_type: "register_interest" | "question" | "meeting_request";
  question_text?: string | null;
  status: "new" | "contacted" | "negotiating" | "approved" | "closed";
  admin_response?: string | null;
  internal_notes?: string | null;
  assignee?: { id: number; name: string } | null;
  responded_at?: string | null;
  created_at: string;
}
