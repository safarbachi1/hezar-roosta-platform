"""Pre-retrieval RBAC + ABAC authorization filter for Secure RAG."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.observability import metrics

Classification = Literal["public", "internal", "confidential"]

# Maximum classification tiers each role may ever access (server-side enforcement).
ROLE_CLASSIFICATION_CEILING: dict[str, set[str]] = {
    "public": {"public"},
    "village_lead": {"public", "internal"},
    "field_executor": {"public", "internal"},
    "supervisor": {"public", "internal", "confidential"},
    "provincial_rep": {"public", "internal", "confidential"},
    "subsidiary_ceo": {"public", "internal", "confidential"},
    "holding_admin": {"public", "internal", "confidential"},
    "internal_service": {"public", "internal", "confidential"},
}

HOLDING_WIDE_ROLES = {"holding_admin", "internal_service"}
COMPANY_SCOPED_ROLES = {"subsidiary_ceo", "field_executor", "supervisor", "village_lead"}
PROVINCE_SCOPED_ROLES = {"provincial_rep", "village_lead", "field_executor", "supervisor"}


class UserScope(BaseModel):
    """Caller authorization scope forwarded by the Backend Proxy or Public Gateway."""

    user_id: str | None = None
    role: str = Field(default="public", description="Caller RBAC role.")
    company_id: int | str | None = None
    province_id: int | str | None = None
    village_id: int | str | None = None
    village_ids: list[int | str] = Field(default_factory=list)
    project_id: int | str | None = None
    project_ids: list[int | str] = Field(default_factory=list)
    allowed_classifications: list[str] = Field(default_factory=lambda: ["public"])


class KnowledgeDocument(BaseModel):
    """Indexed or dynamically supplied RAG document with security classification & ABAC tags."""

    doc_id: str
    title: str
    content: str
    source: str
    classification: Classification = "public"
    company_id: int | str | None = None
    province_id: int | str | None = None
    village_id: int | str | None = None
    project_id: int | str | None = None
    sector: str | None = None
    is_demo: bool = True
    metadata: dict[str, Any] = Field(default_factory=dict)


@dataclass(frozen=True)
class PreFilterResult:
    """Result of pre-retrieval RBAC/ABAC filtering."""

    authorized_docs: list[KnowledgeDocument]
    denied_count: int
    effective_classifications: list[str]
    denial_reasons: dict[str, int] = field(default_factory=dict)


def effective_classifications(user_scope: UserScope) -> set[str]:
    """Compute allowed classifications by intersecting role ceiling and caller scope."""
    normalized_role = (user_scope.role or "public").strip().lower()
    ceiling = ROLE_CLASSIFICATION_CEILING.get(normalized_role, {"public"})
    requested = {c.strip().lower() for c in (user_scope.allowed_classifications or ["public"])}
    allowed = ceiling.intersection(requested)
    # Public users can only ever see public documents.
    if normalized_role == "public":
        return {"public"}
    return allowed or {"public"}


def _is_document_authorized(doc: KnowledgeDocument, user_scope: UserScope, allowed_cls: set[str]) -> tuple[bool, str | None]:
    role = (user_scope.role or "public").strip().lower()

    # 1. Classification gate (strictest first).
    if doc.classification not in allowed_cls:
        return False, "classification_denied"

    # Public documents are readable across roles (ABAC restricts internal & confidential tiers).
    if doc.classification == "public":
        return True, None

    if role == "public":
        return False, "public_only_policy"

    if role in HOLDING_WIDE_ROLES:
        # Holding admin still respects explicit narrowing if caller explicitly set one.
        if user_scope.company_id is not None and doc.company_id is not None:
            if str(doc.company_id) != str(user_scope.company_id):
                return False, "company_scope_mismatch"
        return True, None

    # 3. Company ABAC isolation for non-public documents.
    if doc.company_id is not None:
        if role in COMPANY_SCOPED_ROLES:
            if user_scope.company_id is None:
                # Fail-closed when a company-scoped role omits company_id on company-owned docs.
                return False, "missing_company_scope"
            if str(doc.company_id) != str(user_scope.company_id):
                return False, "company_scope_mismatch"

    # 4. Province ABAC isolation.
    if doc.province_id is not None and role in PROVINCE_SCOPED_ROLES:
        if role == "provincial_rep" and user_scope.province_id is None:
            return False, "missing_province_scope"
        if user_scope.province_id is not None and str(doc.province_id) != str(user_scope.province_id):
            return False, "province_scope_mismatch"

    # 5. Village ABAC isolation.
    scoped_villages = {str(v) for v in user_scope.village_ids}
    if user_scope.village_id is not None:
        scoped_villages.add(str(user_scope.village_id))
    if doc.village_id is not None and scoped_villages:
        if str(doc.village_id) not in scoped_villages:
            return False, "village_scope_mismatch"

    # 6. Project ABAC isolation.
    scoped_projects = {str(p) for p in user_scope.project_ids}
    if user_scope.project_id is not None:
        scoped_projects.add(str(user_scope.project_id))
    if doc.project_id is not None and scoped_projects:
        if str(doc.project_id) not in scoped_projects:
            return False, "project_scope_mismatch"

    return True, None


def filter_documents(
    documents: list[KnowledgeDocument],
    user_scope: UserScope,
) -> PreFilterResult:
    """Strictly filter documents BEFORE tokenization, IDF computation, or similarity scoring."""
    allowed_cls = effective_classifications(user_scope)
    authorized: list[KnowledgeDocument] = []
    denial_reasons: dict[str, int] = {}
    denied_count = 0

    for doc in documents:
        ok, reason = _is_document_authorized(doc, user_scope, allowed_cls)
        if ok:
            authorized.append(doc)
        else:
            denied_count += 1
            key = reason or "denied"
            denial_reasons[key] = denial_reasons.get(key, 0) + 1

    if denied_count > 0:
        metrics.record_security_event(
            "rbac_prefilter_denied",
            {
                "role": user_scope.role,
                "denied_count": denied_count,
                "reasons": denial_reasons,
            },
        )

    return PreFilterResult(
        authorized_docs=authorized,
        denied_count=denied_count,
        effective_classifications=sorted(allowed_cls),
        denial_reasons=denial_reasons,
    )
