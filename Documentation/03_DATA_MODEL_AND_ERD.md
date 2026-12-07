# سند مدل داده و نمودار ERD — سامانه جامع «طرح هزار روستا»

**نسخه سند:** ۱.۰  
**موتور پایگاه داده هدف:** PostgreSQL 16 + PostGIS (Production/Staging) | سازگاری با SQLite 3 (توسعه و آزمون لوکال)  
**سیستم مختصات مرجع:** WGS 84 (`SRID 4326`)

---

## ۱. اصول طراحی مدل داده

1. **جداسازی شناسه‌ها و کنترل نسخه:** تمام جداول عملیاتی اصلی دارای `id` (BigInt Auto-Increment یا UUID بسته به ماهیت توزیع)، `client_uuid` (برای رکوردهای همگام‌سازی موبایل)، `record_version` (برای Optimistic Locking و جلوگیری از بازنویسی خاموش) و `deleted_at` (Soft Delete برای حفظ تاریخچه) هستند.
2. **حاکمیت و طبقه‌بندی داده:** رکوردهای تحلیلی و عملیاتی دارای ستون‌های استاندارد `classification` (`public` | `internal` | `confidential`)، `data_source`، `recorded_at`، `recorded_by`، `measurement_unit`، `validation_status` و `is_demo` هستند.
3. **سازگاری دوگانه مکانی (Spatial Abstraction):**
   - در **PostgreSQL + PostGIS:** ستون `location` از نوع `geometry(Point, 4326)` با ایندکس `GIST` (و در صورت نیاز `boundary` از نوع `geometry(MultiPolygon, 4326)`).
   - در **SQLite لوکال (ENV-02):** ستون‌های عددی `latitude` و `longitude` (Decimal 10,7) به همراه `geojson`، و همگام‌سازی خودکار این دو در لایه Repository هنگام ثبت یا ویرایش.
4. **زنجیره تغییرناپذیر ممیزی (Hash-Chained Audit):** جدول `audit_logs` بدون مجوز `UPDATE` یا `DELETE` در سطح کاربر Runtime پایگاه داده است و یکپارچگی هر رکورد با `prev_hash` و `record_hash` تضمین می‌شود.

---

## ۲. نمودار جامع موجودیت-رابطه (ERD)

```mermaid
erDiagram
    organizations ||--o{ users : employs
    organizations ||--o{ projects : proposes
    organizations ||--o{ tickets : handles

    provinces ||--o{ counties : contains
    counties ||--o{ villages : contains
    provinces ||--o{ villages : groups

    users ||--o{ user_role_assignments : has
    roles ||--o{ user_role_assignments : assigned_to
    roles ||--o{ role_permission : grants
    permissions ||--o{ role_permission : mapped_in
    users ||--o{ user_delegations : delegates_from
    users ||--o{ user_delegations : delegates_to

    villages ||--o{ village_capacities : has
    villages ||--o{ village_scores : scored_by
    scoring_criteria ||--o{ village_scores : defines_weight
    villages ||--o{ village_reviews : reviewed_in
    users ||--o{ village_reviews : writes
    villages ||--o{ projects : hosts

    projects ||--o{ project_milestones : breaks_into
    projects ||--o{ project_reports : tracks
    project_milestones ||--o{ project_reports : updates
    users ||--o{ project_reports : submits
    project_reports ||--o{ report_attachments : includes
    projects ||--o{ project_discrepancies : has
    project_reports ||--o{ project_discrepancies : triggers
    projects ||--o{ project_transitions : logs_state

    projects ||--o| effectiveness_baselines : has_baseline
    projects ||--o{ effectiveness_evaluations : evaluated_by

    users ||--o{ tickets : creates_or_assigned
    tickets ||--o{ ticket_messages : contains
    users ||--o{ notifications : receives
    villages ||--o{ public_feedback : subject_of
    projects ||--o{ public_feedback : subject_of
    tickets ||--o| public_feedback : linked_ticket

    users ||--o{ sync_outbox_receipts : sends
    users ||--o{ sync_conflicts : triggers_or_resolves
    users ||--o{ audit_logs : actor_in

    projects ||--o{ ai_evaluations : evaluated_by_ai
    users ||--o{ ai_query_logs : asks_ai
    rag_documents ||--o{ ai_query_logs : cited_in

    organizations {
        bigint id PK
        string code UK
        string name
        string type "holding | subsidiary"
        string sector "agriculture | livestock | fisheries | tourism | governance"
        boolean is_active
        boolean is_demo
        timestamp created_at
    }

    provinces {
        bigint id PK
        string code UK
        string name
        string geojson
    }

    counties {
        bigint id PK
        bigint province_id FK
        string code UK
        string name
    }

    users {
        bigint id PK
        bigint organization_id FK
        string full_name
        string email UK
        string mobile UK
        string password_hash "Argon2id"
        boolean mfa_enabled
        string mfa_secret_enc
        boolean is_active
        timestamp last_login_at
        boolean is_demo
    }

    roles {
        bigint id PK
        string slug UK
        string title_fa
        int hierarchy_level
        boolean mfa_required
    }

    permissions {
        bigint id PK
        string slug UK "e.g. projects.approve"
        string module
        string description_fa
    }

    role_permission {
        bigint role_id FK
        bigint permission_id FK
    }

    user_role_assignments {
        bigint id PK
        bigint user_id FK
        bigint role_id FK
        bigint organization_id FK "ABAC company_id"
        bigint province_id FK "ABAC province_id"
        bigint village_id FK "ABAC village_id"
        bigint project_id FK "ABAC project_id"
        boolean is_active
        timestamp assigned_at
    }

    user_delegations {
        bigint id PK
        bigint delegator_id FK
        bigint delegatee_id FK
        bigint role_id FK
        json scope_json
        timestamp starts_at
        timestamp ends_at
        boolean is_revoked
    }

    villages {
        bigint id PK
        bigint province_id FK
        bigint county_id FK
        string national_code UK
        string name
        decimal latitude
        decimal longitude
        string location_wkt "PostGIS Point SRID 4326"
        int population
        int active_workforce
        decimal composite_score
        string selection_status "candidate | shortlisted | selected | excluded"
        string classification "public | internal | confidential"
        string data_source
        timestamp recorded_at
        bigint recorded_by FK
        string validation_status
        int record_version
        boolean is_demo
    }

    village_capacities {
        bigint id PK
        bigint village_id FK
        string sector "agriculture | livestock | fisheries | tourism | infrastructure"
        string indicator_name
        decimal value
        string measurement_unit
        string data_source
        timestamp recorded_at
        bigint recorded_by FK
        string validation_status
    }

    scoring_criteria {
        bigint id PK
        string code UK
        string title_fa
        decimal weight_pct
        json formula_config
        boolean is_active
        bigint updated_by FK
    }

    village_scores {
        bigint id PK
        bigint village_id FK
        bigint criterion_id FK
        decimal raw_value
        decimal weighted_score
        timestamp calculated_at
    }

    village_reviews {
        bigint id PK
        bigint village_id FK
        bigint user_id FK
        string reviewer_role
        text comment
        int local_readiness_rating
        uuid client_uuid UK
        timestamp recorded_at
    }

    projects {
        bigint id PK
        string project_code UK
        bigint organization_id FK
        bigint village_id FK
        string title
        string sector
        text description
        decimal approved_budget_irr
        decimal spent_budget_irr
        decimal physical_progress_pct
        string status "draft | submitted | approved | in_progress | paused | revision_requested | completed | rejected"
        string approval_tier "company | holding"
        string classification
        bigint created_by FK
        bigint supervisor_id FK
        int record_version
        boolean is_demo
    }

    project_milestones {
        bigint id PK
        bigint project_id FK
        string title
        int sequence_order
        decimal allocated_budget_irr
        decimal weight_pct
        decimal progress_pct
        date due_date
        string status "pending | in_progress | submitted | approved | delayed"
        int record_version
    }

    project_reports {
        bigint id PK
        bigint project_id FK
        bigint milestone_id FK
        bigint reporter_id FK
        bigint inspector_id FK
        string report_type "daily | periodic | inspection"
        text summary
        decimal reported_progress_pct
        decimal financial_spent_irr
        decimal gps_lat
        decimal gps_lng
        string inspection_status "pending | approved | rejected | revision_requested"
        text inspection_note
        uuid client_uuid UK
        string idempotency_key
        int record_version
        timestamp captured_at
    }

    report_attachments {
        bigint id PK
        bigint report_id FK
        string storage_disk "private_s3 | local_private"
        string storage_path
        string original_name
        string mime_type
        bigint size_bytes
        string sha256_hash
        string scan_status "pending | clean | quarantined"
    }

    project_discrepancies {
        bigint id PK
        bigint project_id FK
        bigint report_id FK
        bigint raised_by FK
        bigint assignee_id FK
        string severity "low | medium | high | critical"
        text description
        date due_date
        string status "open | in_progress | resolved | verified_closed"
        text resolution_note
        timestamp closed_at
    }

    project_transitions {
        bigint id PK
        bigint project_id FK
        bigint actor_id FK
        string from_status
        string to_status
        text reason
        timestamp transitioned_at
    }

    effectiveness_baselines {
        bigint id PK
        bigint project_id FK
        decimal baseline_avg_income_irr
        int baseline_jobs_count
        decimal external_support_dependency_pct
        string data_source
        timestamp recorded_at
        bigint recorded_by FK
    }

    effectiveness_evaluations {
        bigint id PK
        bigint project_id FK
        bigint evaluator_id FK
        date evaluation_date
        decimal income_before_irr
        decimal income_after_irr
        int jobs_created
        decimal continuity_score
        decimal external_dependency_pct
        text stakeholder_feedback
        string self_reliance_verdict "dependent | transitioning | self_reliant"
        string validation_status
    }

    tickets {
        bigint id PK
        string ticket_number UK
        bigint requester_id FK
        bigint assigned_organization_id FK
        bigint assigned_user_id FK
        string category
        string priority "urgent | normal | suggestion"
        string status "open | assigned | in_progress | resolved | closed"
        timestamp sla_due_at
        timestamp resolved_at
    }

    ticket_messages {
        bigint id PK
        bigint ticket_id FK
        bigint sender_id FK
        text body
        boolean is_internal_note
        timestamp created_at
    }

    notifications {
        bigint id PK
        bigint user_id FK
        string type
        string title
        text body
        json data_json
        timestamp read_at
        timestamp created_at
    }

    public_feedback {
        bigint id PK
        string tracking_code UK "e.g. HR-1405-XXXX"
        bigint village_id FK
        bigint project_id FK
        bigint linked_ticket_id FK
        string category
        text message_body
        string ai_sentiment
        string ai_urgency
        string public_status "received | under_review | forwarded | answered | closed"
        text public_response
        timestamp created_at
    }

    sync_outbox_receipts {
        bigint id PK
        string idempotency_key UK
        uuid client_uuid
        bigint user_id FK
        string entity_type
        bigint server_entity_id
        string result_status "synced | duplicate_ignored | conflict"
        timestamp processed_at
    }

    sync_conflicts {
        bigint id PK
        uuid client_uuid
        bigint user_id FK
        string entity_type
        bigint entity_id
        int expected_version
        int server_version
        json client_payload
        json server_snapshot
        string status "pending | resolved_client | resolved_server | merged"
        bigint resolved_by FK
        timestamp resolved_at
    }

    audit_logs {
        bigint id PK
        bigint actor_id FK
        string actor_role
        string action
        string target_type
        string target_id
        string ip_address
        string user_agent
        json old_values_redacted
        json new_values_redacted
        string prev_hash
        string record_hash
        timestamp created_at
    }

    ai_evaluations {
        bigint id PK
        bigint project_id FK
        int version_no
        decimal suitability_score
        decimal confidence
        json breakdown_json
        json strengths_json
        json weaknesses_json
        json risks_json
        json recommendations_json
        json sources_json
        bigint triggered_by FK
        timestamp created_at
    }

    rag_documents {
        bigint id PK
        string doc_code UK
        string title
        string classification "public | internal | confidential"
        bigint organization_id FK
        bigint province_id FK
        bigint village_id FK
        bigint project_id FK
        text content_text
        json metadata_json
        timestamp updated_at
    }

    ai_query_logs {
        bigint id PK
        bigint user_id FK
        string user_role
        string endpoint
        boolean injection_flagged
        boolean pii_redacted
        decimal confidence
        json cited_doc_ids
        timestamp created_at
    }
```

---

## ۳. تشریح روابط کلیدی و قواعد یکپارچگی

### ۳.۱. همگام‌سازی و کنترل هم‌زمانی (Optimistic Locking)
- جداول `villages`، `projects`، `project_milestones` و `project_reports` دارای ستون `record_version` (پیش‌فرض `1`) هستند.
- هر ویرایش برخط یا همگام‌سازی آفلاین موظف به ارسال `expected_version` است؛ در صورت عدم تطابق با مقدار فعلی پایگاه داده، تراکنش تغییر اعمال نمی‌شود و در مسیر آفلاین یک رکورد در `sync_conflicts` ایجاد می‌گردد.

### ۳.۲. تفکیک دسترسی مکانی و سازمانی (ABAC)
- جدول `user_role_assignments` ستون‌های اختیاری `organization_id`، `province_id`، `village_id` و `project_id` را نگهداری می‌کند. مقدار `NULL` در یک ستون دامنه در ترکیب با سطح سلسله‌مراتب نقش (`hierarchy_level`) معنای کل محدوده در سطح بالاتر را دارد، در حالی که برای نقش‌های محدود (مانند نماینده استان یا راهبر روستا) مقداردهی صریح این کلیدهای خارجی اجباری است.

### ۳.۳. یکپارچگی Audit Log تغییرناپذیر
- هنگام درج ردیف $N$ در جدول `audit_logs`:
  `record_hash = SHA256(prev_hash | actor_id | action | target_type | target_id | old_values_redacted | new_values_redacted | created_at)`
- وجود هرگونه دست‌کاری یا حذف دستی در دیتابیس باعث گسست زنجیره هش شده و در بررسی دوره‌ای یا نمایش صفحه `GET /api/v1/iam/audit-logs` کشف می‌شود.

### ۳.۴. شاخص‌گذاری (Indexing Strategy)
- **ایندکس‌های مکانی:** `CREATE INDEX idx_villages_location_gist ON villages USING GIST (location);` (در PostgreSQL) و ایندکس ترکیبی `(province_id, county_id)` برای SQLite و فیلترهای سریع.
- **ایندکس‌های ABAC و فیلتر:** `(organization_id, status)` روی `projects`؛ `(project_id, inspection_status)` روی `project_reports`؛ `(user_id, is_active)` روی `user_role_assignments`.
- **ایندکس‌های Idempotency:** کلید یکتا روی `sync_outbox_receipts(idempotency_key)` و `project_reports(client_uuid)`.
