# قرارداد رسمی API نسخه ۱ (`/api/v1`) — طرح هزار روستا

## ۱. اصول مشترک
- **Base URL Backend:** `http://localhost:8000/api/v1`
- **Base URL AI Service:** `http://localhost:8001/ai/v1` (فراخوانی داخلی یا از طریق Backend Proxy با توکن داخلی + Scope کاربر)
- **فرمت استاندارد پاسخ موفق:**
```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "per_page": 20, "total": 100, "is_demo": true }
}
```
- **فرمت استاندارد خطا:**
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_SCOPE",
    "message": "پیام فارسی شفاف",
    "details": {}
  }
}
```
- **هدرهای کلیدی:**
  - `Authorization: Bearer <token>`
  - `Idempotency-Key: <uuid-v4>` (اجباری برای همگام‌سازی آفلاین و عملیات تغییر وضعیت حساس)
  - `Accept: application/json`

## ۲. Endpoints اصلی Backend (`/api/v1`)

### Auth & IAM
- `POST /auth/login` (email/username, password, mfa_code optional -> returns token + user + roles + scopes + mfa_required)
- `POST /auth/mfa/verify`
- `POST /auth/logout`
- `GET /auth/me`
- `GET /iam/organizations` (Holding & Subsidiary Companies: agriculture, livestock, fisheries, tourism)
- `GET /iam/provinces` (Iran provinces + counties)
- `GET /iam/roles` | `POST /iam/roles` | `PUT /iam/roles/{id}`
- `GET /iam/users` | `POST /iam/users` | `PUT /iam/users/{id}/assignments` (assign company/province/village/project + delegation)
- `GET /iam/audit-logs` (immutable audit trail with hash chain verification)

### Villages & Selection (ماژول ۴)
- `GET /villages` (filters: province_id, county, sector, min_score, status, q)
- `POST /villages` | `GET /villages/{id}` | `PUT /villages/{id}`
- `GET /villages/scoring-criteria` | `PUT /villages/scoring-criteria` (configurable weights & formulas)
- `POST /villages/{id}/recalculate-score`
- `POST /villages/{id}/reviews` (human opinions: provincial_rep, village_lead, expert)

### Operations & Projects (ماژول ۲)
- `GET /projects` (RBAC+ABAC scoped; filters: company_id, province_id, village_id, sector, status)
- `POST /projects` (proposal by subsidiary company)
- `GET /projects/{id}` | `PUT /projects/{id}`
- `POST /projects/{id}/transition` (submit, approve, reject, start, pause, resume, request_revision, complete; server-enforced workflow & SoD)
- `GET /projects/{id}/milestones` | `POST /projects/{id}/milestones` | `PUT /milestones/{id}`
- `GET /projects/{id}/reports` | `POST /projects/{id}/reports` (daily/periodic progress + financial spent + GPS + attachments)
- `POST /reports/{id}/inspect` (supervisor approval/rejection/discrepancy/revision request — SoD: executor cannot self-approve)
- `POST /projects/{id}/discrepancies` | `PATCH /discrepancies/{id}` (must have assignee & due_date)
- `POST /projects/{id}/ai-evaluate` (triggers AI suitability & feasibility evaluation via `ai-service` and persists versioned result)

### GIS & Spatial (ماژول ۳)
- `GET /gis/layers` (FeatureCollection GeoJSON for villages & projects, role-scoped; financial fields stripped unless authorized)
- `GET /gis/analytics/density` (province/sector clustering & heatmap data)
- `GET /gis/analytics/compare` (compare two provinces or districts)

### Effectiveness & Sustainability (ماژول ۶)
- `GET /projects/{id}/effectiveness`
- `POST /projects/{id}/effectiveness/baseline`
- `POST /projects/{id}/effectiveness/evaluations` (outputs, income_before, income_after, jobs_created, continuity_score, external_dependency_pct, stakeholder_feedback, self_reliance_verdict)
- `GET /analytics/effectiveness-summary` (holding & company level impact vs output metrics)

### Support & Ticketing (ماژول ۹)
- `GET /tickets` | `POST /tickets` | `GET /tickets/{id}`
- `POST /tickets/{id}/assign` (assign to company/user + SLA deadline)
- `POST /tickets/{id}/messages`
- `PATCH /tickets/{id}/status`
- `GET /notifications` | `POST /notifications/{id}/read`
- `GET /tickets/metrics/sla`

### Offline Mobile Sync (بخش ۷)
- `GET /sync/bootstrap` (assigned villages, projects, milestones, scoring criteria for field user)
- `POST /sync/push` (batch of `client_uuid`, `entity_type`, `expected_version`, `payload`, `gps_lat`, `gps_lng`, `captured_at`, `Idempotency-Key` -> returns `synced`, `duplicate_ignored`, `conflicts`)
- `GET /sync/conflicts` | `POST /sync/conflicts/{id}/resolve`

### Reports & Exports (ماژول ۱۰)
- `GET /reports/dashboard` (role-specific KPIs)
- `GET /reports/export?type=projects|villages|effectiveness&format=csv|json` (server-side scoped export)

### Public People's Portal (ماژول ۸ — Allowlist Strictly Enforced)
- `GET /public/overview` (aggregate counts, non-confidential)
- `GET /public/map` (public GeoJSON: village name, province, sector, public project title, progress_pct, status — NO financials, contracts, or PII)
- `GET /public/villages` | `GET /public/villages/{id}`
- `GET /public/projects` | `GET /public/projects/{id}`
- `POST /public/feedback` (creates public feedback/complaint -> returns `tracking_code` e.g. `HR-1405-XXXX`)
- `GET /public/feedback/{tracking_code}` (status, assigned unit, public response — NO internal notes)
- `POST /public/ai-ask` (public-only RAG scope, prompt-injection guarded)

### AI Assistant Gateway (ماژول ۷ — via Backend Proxy)
- `POST /ai/assistant/query` (forwards authenticated user role + ABAC scope + query to `ai-service`, logs audit event)
- `POST /ai/anomalies/scan` (detects report discrepancies & conflict alerts within user scope)

## ۳. Endpoints سرویس هوش مصنوعی (`ai-service` on `:8001`)
- `GET /health`
- `POST /ai/v1/evaluate-project` (matches project proposal with village dossier; returns `score`, `confidence`, `suitability_breakdown`, `strengths`, `weaknesses`, `risks`, `recommendations`, `sources`)
- `POST /ai/v1/rag/query` (enforces `user_scope` Pre-Filter BEFORE document retrieval; blocks prompt injection; masks PII before external boundary)
- `POST /ai/v1/detect-discrepancy` (compares field report text/metrics vs baseline/previous reports)
- `POST /ai/v1/analyze-feedback` (sentiment, urgency, category, suggested company routing for public feedback)
- `POST /ai/v1/summarize-executive` (role-scoped executive summary with citations)
