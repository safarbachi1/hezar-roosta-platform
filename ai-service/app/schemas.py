"""Pydantic request and response envelope schemas matching API_CONTRACT_V1.md."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from app.analyzers.discrepancy_detector import BaselineSnapshot, ReportSnapshot
from app.analyzers.executive_summarizer import SummaryRecord
from app.analyzers.project_evaluator import ProjectProposal, VillageDossier
from app.security.rbac_filter import KnowledgeDocument, UserScope


class ApiResponse(BaseModel):
    """Standard success envelope defined in API_CONTRACT_V1.md."""

    success: bool = True
    data: dict[str, Any]
    meta: dict[str, Any] = Field(default_factory=dict)


class EvaluateProjectRequest(BaseModel):
    """Input payload for POST /ai/v1/evaluate-project."""

    proposal: ProjectProposal
    village: VillageDossier


class RagQueryRequest(BaseModel):
    """Input payload for POST /ai/v1/rag/query."""

    query: str = Field(min_length=1, max_length=4000)
    user_scope: UserScope = Field(default_factory=UserScope)
    context_documents: list[KnowledgeDocument] = Field(default_factory=list)
    top_k: int = Field(default=4, ge=1, le=20)


class DetectDiscrepancyRequest(BaseModel):
    """Input payload for POST /ai/v1/detect-discrepancy."""

    project_id: int | str | None = None
    sector: str = "agriculture"
    baseline: BaselineSnapshot
    current_report: ReportSnapshot
    previous_reports: list[ReportSnapshot] = Field(default_factory=list)


class AnalyzeFeedbackRequest(BaseModel):
    """Input payload for POST /ai/v1/analyze-feedback."""

    text: str = Field(min_length=1, max_length=5000)
    province_name: str | None = None
    village_name: str | None = None


class SummarizeExecutiveRequest(BaseModel):
    """Input payload for POST /ai/v1/summarize-executive."""

    user_scope: UserScope = Field(default_factory=UserScope)
    records: list[SummaryRecord] = Field(default_factory=list)
    focus_topic: str = ""
