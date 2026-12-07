"""Public feedback & complaint sentiment, category, urgency, and routing analyzer."""

from __future__ import annotations

from typing import Any

from app.observability import metrics
from app.security.anonymizer import anonymize_for_external_llm
from app.security.prompt_guard import check_prompt_safety, normalize_for_security

_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "agriculture": ("کشاورزی", "گلخانه", "باغ", "بذر", "کود", "زراعت", "محصول", "آبیاری قطره‌ای", "agriculture", "greenhouse"),
    "livestock": ("دام", "دامداری", "گوسفند", "گاو", "شیر", "مرغ", "علوفه", "پرواربندی", "livestock", "dairy"),
    "fisheries": ("شیلات", "ماهی", "قزل‌آلا", "استخر", "آبزیان", "تکثیر", "fisheries", "aquaculture"),
    "tourism": ("گردشگری", "بوم‌گردی", "بومگردی", "اقامتگاه", "مسافر", "صنایع دستی", "tourism", "ecotourism"),
    "water": ("آب", "چاه", "قنات", "خشکسالی", "لوله‌کشی", "کم‌آبی", "آبرسانی", "water", "irrigation"),
    "delay": ("تاخیر", "تأخیر", "توقف", "متوقف", "کند", "وعده", "زمان‌بندی", "نیمه‌کاره", "delay", "stalled"),
    "transparency": ("فساد", "رانت", "شفافیت", "مغایرت", "بودجه", "تخلف", "تبعیض", "حسابرسی", "پیمانکار", "corruption", "transparency"),
}

_URGENT_KEYWORDS = (
    "فوری",
    "خطر",
    "بحران",
    "تخلف",
    "فساد",
    "توقف کامل",
    "خسارت",
    "تهدید",
    "قطع آب",
    "اضطراری",
    "urgent",
    "emergency",
    "fraud",
)
_NEGATIVE_KEYWORDS = (
    "مشکل",
    "اعتراض",
    "نارضایتی",
    "شکایت",
    "ضعیف",
    "خراب",
    "تاخیر",
    "تأخیر",
    "نیمه‌کاره",
    "بد",
    "کمبود",
    "نامناسب",
    "مغایرت",
    "complaint",
    "bad",
    "poor",
)
_POSITIVE_KEYWORDS = (
    "تشکر",
    "سپاس",
    "عالی",
    "موفق",
    "مفید",
    "اشتغال",
    "رضایت",
    "پیشنهاد",
    "خوب",
    "بهبود",
    "thank",
    "great",
    "good",
)

_ROUTING_TABLE = {
    "agriculture": {"company_id": 1, "company_name": "شرکت کشت و صنعت مردمی", "unit": "معاونت عملیات کشاورزی"},
    "water": {"company_id": 1, "company_name": "شرکت کشت و صنعت مردمی", "unit": "کارگروه منابع آب و آبیاری"},
    "livestock": {"company_id": 2, "company_name": "شرکت دامپروری پایدار روستا", "unit": "معاونت عملیات دامپروری"},
    "fisheries": {"company_id": 3, "company_name": "شرکت آبزیان اقتصاد مردمی", "unit": "معاونت عملیات شیلات"},
    "tourism": {"company_id": 4, "company_name": "شرکت بوم‌گردی هزار روستا", "unit": "معاونت گردشگری روستایی"},
    "delay": {"company_id": None, "company_name": "دفتر نظارت و راهبری هلدینگ", "unit": "واحد کنترل پروژه و SLA"},
    "transparency": {"company_id": None, "company_name": "دفتر بازرسی و شفافیت هلدینگ", "unit": "کمیته صیانت و حسابرسی"},
    "general": {"company_id": None, "company_name": "دبیرخانه ارتباط با مردم طرح هزار روستا", "unit": "واحد رسیدگی عمومی"},
}


def analyze_feedback(text: str, *, province_name: str | None = None, village_name: str | None = None) -> dict[str, Any]:
    """Classify public feedback sentiment, domain category, urgency, SLA, and subsidiary routing."""
    guard = check_prompt_safety(text, raise_on_block=True, context_label="analyze_feedback")
    normalized = normalize_for_security(guard.sanitized_text).lower()
    # Mask any accidentally included citizen PII before audit/reporting.
    anon = anonymize_for_external_llm(guard.sanitized_text)

    category_scores: dict[str, int] = {}
    matched_keywords: list[str] = []
    for cat, words in _CATEGORY_KEYWORDS.items():
        hits = [w for w in words if w in normalized]
        if hits:
            category_scores[cat] = len(hits)
            matched_keywords.extend(hits)

    if category_scores:
        # Prioritize transparency/delay when tied with general domain words if severe signals exist
        best_category = max(category_scores.items(), key=lambda item: item[1])[0]
    else:
        best_category = "general"

    urgent_hits = [w for w in _URGENT_KEYWORDS if w in normalized]
    neg_hits = [w for w in _NEGATIVE_KEYWORDS if w in normalized]
    pos_hits = [w for w in _POSITIVE_KEYWORDS if w in normalized]

    if urgent_hits or (best_category == "transparency" and len(neg_hits) >= 1):
        sentiment = "urgent"
        urgency_score = round(min(0.98, 0.72 + 0.08 * len(urgent_hits) + 0.04 * len(neg_hits)), 2)
        priority = "urgent"
        sla_hours = 24  # OD-03 urgent SLA
    elif len(neg_hits) > len(pos_hits):
        sentiment = "negative"
        urgency_score = round(min(0.74, 0.45 + 0.08 * len(neg_hits)), 2)
        priority = "high" if len(neg_hits) >= 2 else "normal"
        sla_hours = 72  # OD-03 normal complaint SLA
    elif pos_hits and not neg_hits:
        sentiment = "positive"
        urgency_score = 0.15
        priority = "low"
        sla_hours = 168  # OD-03 7-day suggestion/feedback SLA
    else:
        sentiment = "neutral"
        urgency_score = 0.35
        priority = "normal"
        sla_hours = 72

    routing = _ROUTING_TABLE[best_category]
    metrics.record_feedback(sentiment)

    reasons = [
        f"دسته‌بندی موضوعی «{best_category}» بر اساس واژگان کلیدی شناسایی‌شده ({', '.join(matched_keywords[:5]) or 'عمومی'}) تعیین شد.",
        f"احساسات «{sentiment}» با امتیاز فوریت {urgency_score} و مهلت پاسخ‌گویی {sla_hours} ساعته (مطابق OD-03) ارزیابی شد.",
    ]
    if anon.redactions_count > 0:
        reasons.append("اطلاعات هویتی/تماس شهروند به‌صورت خودکار برای حفظ حریم خصوصی پوشانده شد.")

    return {
        "sentiment": sentiment,
        "category": best_category,
        "urgency_score": urgency_score,
        "priority": priority,
        "suggested_sla_hours": sla_hours,
        "suggested_company": routing,
        "sanitized_excerpt": anon.anonymized_text,
        "pii_redacted": anon.redactions_count > 0,
        "keywords_matched": list(dict.fromkeys(matched_keywords + urgent_hits + neg_hits + pos_hits)),
        "confidence": round(min(0.94, 0.58 + 0.07 * len(set(matched_keywords + urgent_hits + neg_hits + pos_hits))), 3),
        "reasons": reasons,
        "sources": [
            {"source": "knowledge_base:OD-03_ticket_sla", "title": "ضوابط SLA پاسخ‌گویی به تیکت‌ها و شکایات مردمی"},
            {"source": "knowledge_base:OD-07_subsidiary_routing", "title": "ساختار ۴ شرکت تخصصی تابعه اقتصاد مردمی"},
        ],
        "uncertainty_note": (
            "تخصیص نهایی تیکت به واحد اجرایی و تغییر وضعیت شکایت نیازمند تایید اپراتور مسئول پشتیبانی است."
        ),
        "location_context": {"province_name": province_name, "village_name": village_name},
        "is_demo": True,
    }
