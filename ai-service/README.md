# Hezar Roosta AI & Secure RAG Service (`ai-service`)

Independent Python 3.13 + FastAPI microservice for the **Hezar Roosta (طرح هزار روستا)** platform, implementing:

- **Pre-Retrieval RBAC/ABAC Filtering** (`app/security/rbac_filter.py`): Strictly filters documents by role classification ceiling, `allowed_classifications`, `company_id`, `province_id`, `village_id`, and `project_id` *before* tokenization, IDF computation, or similarity scoring.
- **Prompt Injection Defense** (`app/security/prompt_guard.py`): Detects and blocks Persian and English prompt injection, system prompt exfiltration, scope escalation, delimiter injection, and SQL injection patterns (including Arabic/Persian normalization and zero-width obfuscation).
- **PII & Financial Anonymizer** (`app/security/anonymizer.py`): Masks Iranian National IDs, mobile/landline numbers, emails, IBAN/Sheba, bank cards, bank account numbers, and contract identifiers before any external LLM boundary (`AI_EXTERNAL_LLM_ENABLED=false` by default).
- **Hybrid BM25 + TF-IDF Cosine Secure RAG** (`app/rag/engine.py`): Bilingual Persian/English retrieval returning grounded answers with `sources`, `confidence`, `reasons`, `uncertainty_note`, `filtered_count`, and `denied_count`.
- **Explainable Analyzers** (`app/analyzers/`):
  - `project_evaluator.py`: Project-to-village suitability scoring (`0-100`), breakdown, risks, complementary needs, and human-approval governance notice.
  - `discrepancy_detector.py`: Financial burn vs physical progress divergence, schedule lag, regression, duplicate narrative, contradictory village metrics, and GPS deviation detection.
  - `feedback_analyzer.py`: Persian public feedback sentiment, domain category, urgency score, OD-03 SLA routing, and subsidiary company routing.
  - `executive_summarizer.py`: Role-scoped executive summary with RBAC/ABAC pre-filtering.
- **Observability**: `/health` and Prometheus text exposition `/metrics`.

## Local Setup & Tests

```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-platform\ai-service
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```
