"""Role-scoped executive summary generator with RBAC/ABAC pre-filtering and citations."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field

from app.security.anonymizer import anonymize_for_external_llm
from app.security.prompt_guard import validate_texts_safe
from app.security.rbac_filter import KnowledgeDocument, UserScope, filter_documents


class SummaryRecord(BaseModel):
    """Project or portfolio record passed by Backend for executive summarization."""

    record_id: str
    title: str
    sector: str = "general"
    status: str = "active"
    progress_pct: float = Field(default=0.0, ge=0, le=100)
    financial_spent_pct: float | None = Field(default=None, ge=0, le=100)
    risk_flag: bool = False
    summary_note: str = ""
    classification: str = "internal"
    company_id: int | str | None = None
    province_id: int | str | None = None
    village_id: int | str | None = None
    project_id: int | str | None = None


def summarize_executive(
    *,
    user_scope: UserScope,
    records: list[SummaryRecord],
    focus_topic: str = "",
) -> dict[str, Any]:
    """Filter records strictly by RBAC/ABAC first, then synthesize a role-scoped summary."""
    validate_texts_safe(
        [focus_topic, *(f"{r.title} {r.summary_note}" for r in records)],
        context_label="summarize_executive",
    )

    # Convert to KnowledgeDocument to reuse the canonical RBAC/ABAC pre-filter.
    docs = [
        KnowledgeDocument(
            doc_id=rec.record_id,
            title=rec.title,
            content=rec.summary_note or rec.title,
            source=f"portfolio_record:{rec.record_id}",
            classification=rec.classification if rec.classification in {"public", "internal", "confidential"} else "internal",
            company_id=rec.company_id,
            province_id=rec.province_id,
            village_id=rec.village_id,
            project_id=rec.project_id,
            sector=rec.sector,
        )
        for rec in records
    ]

    pre_filter = filter_documents(docs, user_scope)
    allowed_ids = {d.doc_id for d in pre_filter.authorized_docs}
    allowed_records = [r for r in records if r.record_id in allowed_ids]

    if not allowed_records:
        return {
            "summary_fa": (
                "در محدوده دسترسی مجاز شما هیچ رکوردی برای تهیه خلاصه مدیریتی یافت نشد."
            ),
            "key_highlights": [],
            "risk_highlights": [],
            "recommendations": ["بررسی محدوده دسترسی نقش یا افزودن رکوردهای مجاز در درخواست."],
            "sources": [],
            "confidence": 0.2,
            "filtered_count": 0,
            "denied_count": pre_filter.denied_count,
            "uncertainty_note": "عدم دسترسی به داده مجاز مانع از تولید گزارش تحلیلی شد.",
            "is_demo": True,
        }

    avg_progress = round(sum(r.progress_pct for r in allowed_records) / len(allowed_records), 1)
    risk_records = [r for r in allowed_records if r.risk_flag]

    can_see_financials = user_scope.role in {"holding_admin", "subsidiary_ceo", "supervisor", "provincial_rep", "internal_service"}
    highlights = [
        f"تعداد کل پروژه‌های مجاز در دامنه گزارش: {len(allowed_records)} طرح با میانگین پیشرفت فیزیکی {avg_progress}٪."
    ]
    if can_see_financials:
        fin_vals = [r.financial_spent_pct for r in allowed_records if r.financial_spent_pct is not None]
        if fin_vals:
            avg_fin = round(sum(fin_vals) / len(fin_vals), 1)
            highlights.append(f"میانگین جذب بودجه مالی در پروژه‌های مجاز: {avg_fin}٪.")
    else:
        highlights.append("جزئیات مالی مطابق سیاست طبقه‌بندی نقش از این خلاصه حذف شده است.")

    risk_highlights = [
        f"هشدار ریسک در «{r.title}» (پیشرفت {r.progress_pct:.0f}٪): {anonymize_for_external_llm(r.summary_note).anonymized_text}"
        for r in risk_records[:5]
    ]

    summary_fa = (
        f"خلاصه مدیریتی نقش «{user_scope.role}»: از میان {len(records)} رکورد ورودی، "
        f"{len(allowed_records)} رکورد در محدوده مجاز شما بررسی و {pre_filter.denied_count} رکورد غیرمجاز پیش از تحلیل حذف شد. "
        f"میانگین پیشرفت فیزیکی {avg_progress}٪ است و {len(risk_records)} مورد دارای پرچم ریسک شناسایی شد."
    )
    if focus_topic:
        summary_fa += f" محور تمرکز: {focus_topic}."

    sources = [
        {
            "doc_id": r.record_id,
            "title": r.title,
            "source": f"portfolio_record:{r.record_id}",
            "classification": r.classification,
        }
        for r in allowed_records[:10]
    ]

    recommendations = (
        ["اولویت‌بندی بازدید نظارتی برای طرح‌های دارای پرچم ریسک پیش از پرداخت بعدی."]
        if risk_records
        else ["ادامه پایش منظم شاخص‌های اثربخشی و پایداری در پروژه‌های فعال."]
    )

    return {
        "summary_fa": summary_fa,
        "key_highlights": highlights,
        "risk_highlights": risk_highlights,
        "recommendations": recommendations,
        "sources": sources,
        "confidence": 0.87 if len(allowed_records) >= 2 else 0.72,
        "filtered_count": len(allowed_records),
        "denied_count": pre_filter.denied_count,
        "uncertainty_note": (
            "خلاصه مدیریتی صرفاً بازتاب داده‌های مجاز در دامنه RBAC/ABAC شماست و جایگزین تایید رسمی ناظر یا هیئت‌مدیره نیست."
        ),
        "is_demo": True,
    }
