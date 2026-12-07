"""Explainable project-to-village suitability and feasibility evaluator."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.config import get_settings
from app.observability import metrics
from app.security.prompt_guard import validate_texts_safe

Sector = Literal["agriculture", "livestock", "fisheries", "tourism"]
Level = Literal["low", "medium", "high"]
WaterStatus = Literal["abundant", "moderate", "scarce", "critical"]
TargetMarket = Literal["local", "provincial", "national", "export"]


class ProjectProposal(BaseModel):
    """Proposed rural project attributes."""

    project_id: int | str | None = None
    title: str
    sector: Sector
    budget_irr: float = Field(gt=0, description="Total proposed budget in IRR (Rials).")
    water_need_level: Level = "medium"
    infrastructure_need_level: Level = "medium"
    target_market: TargetMarket = "provincial"
    timeline_months: int = Field(default=12, ge=1, le=120)
    expected_jobs: int = Field(default=10, ge=1)
    description: str = ""


class VillageDossier(BaseModel):
    """Village dossier metrics used to evaluate suitability."""

    village_id: int | str | None = None
    name: str
    province_name: str = ""
    population: int = Field(default=500, ge=1)
    workforce_count: int | None = None
    water_status: WaterStatus = "moderate"
    water_score: float | None = Field(default=None, ge=0, le=100)
    infrastructure_score: float = Field(default=60.0, ge=0, le=100)
    sector_capacities: dict[str, float] = Field(default_factory=dict)
    market_access_score: float = Field(default=60.0, ge=0, le=100)
    social_readiness_score: float = Field(default=65.0, ge=0, le=100)
    environmental_limits: list[str] = Field(default_factory=list)
    existing_projects_count: int = Field(default=0, ge=0)
    complementary_sectors: list[str] = Field(default_factory=list)


_WATER_STATUS_SCORE = {
    "abundant": 92.0,
    "moderate": 70.0,
    "scarce": 35.0,
    "critical": 12.0,
}

_WATER_DEMAND_PENALTY = {
    ("critical", "high"): 45.0,
    ("critical", "medium"): 28.0,
    ("critical", "low"): 10.0,
    ("scarce", "high"): 32.0,
    ("scarce", "medium"): 15.0,
    ("scarce", "low"): 4.0,
    ("moderate", "high"): 10.0,
}

_INFRA_MIN_REQUIRED = {
    "low": 35.0,
    "medium": 55.0,
    "high": 75.0,
}

_MARKET_MIN_REQUIRED = {
    "local": 35.0,
    "provincial": 55.0,
    "national": 70.0,
    "export": 82.0,
}

_COMPLEMENTARY_MAP = {
    "agriculture": [
        "زنجیره سرد و انبار فنی محصول",
        "سامانه آبیاری تحت فشار / قطره‌ای",
        "بسته‌بندی و برندینگ تعاونی روستا",
    ],
    "livestock": [
        "مرکز جمع‌آوری شیر یا کشتارگاه بهداشتی منطقه‌ای",
        "تامین پایدار نهاده و علوفه",
        "دامپزشکی و پایش بهداشتی دوره‌ای",
    ],
    "fisheries": [
        "سیستم هوادهی و بازچرخانی آب (RAS)",
        "تامین برق اضطراری و ژنراتور",
        "حمل‌ونقل یخچال‌دار به بازار استان",
    ],
    "tourism": [
        "آموزش مهمانداری به راهبر و جامعه محلی",
        "بهسازی مسیر دسترسی و تابلوهای راهنما",
        "پلتفرم رزرواسیون و استاندارد بوم‌گردی",
    ],
}


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def evaluate_project(proposal: ProjectProposal, village: VillageDossier) -> dict[str, Any]:
    """Compute explainable suitability score, risk breakdown, and recommendations."""
    validate_texts_safe(
        [proposal.title, proposal.description, village.name, village.province_name, *village.environmental_limits],
        context_label="evaluate_project",
    )
    settings = get_settings()
    metrics.record_evaluation(proposal.sector)

    strengths: list[str] = []
    weaknesses: list[str] = []
    risks: list[dict[str, str]] = []
    complementary_needs: list[str] = list(_COMPLEMENTARY_MAP.get(proposal.sector, []))
    recommendations: list[str] = []
    sources: list[dict[str, str]] = [
        {
            "source": "knowledge_base:OD-01_village_scoring",
            "title": "شاخص‌ها و وزن امتیازدهی انتخاب ۱۰۰۰ روستا",
        },
        {
            "source": f"knowledge_base:sector_{proposal.sector}_sop",
            "title": f"دستورالعمل فنی بخش {proposal.sector}",
        },
    ]

    # 1. Resource fit (sector capacity + water compatibility + environmental limits)
    base_sector_cap = float(village.sector_capacities.get(proposal.sector, 55.0))
    water_base = (
        float(village.water_score)
        if village.water_score is not None
        else _WATER_STATUS_SCORE[village.water_status]
    )
    water_penalty = _WATER_DEMAND_PENALTY.get((village.water_status, proposal.water_need_level), 0.0)
    if proposal.sector in {"agriculture", "fisheries"} and proposal.water_need_level == "high" and village.water_status in {"scarce", "critical"}:
        water_penalty += 12.0

    env_penalty = 0.0
    env_limits_lower = [e.lower() for e in village.environmental_limits]
    if any("drought" in e or "خشکسالی" in e or "کم‌آبی" in e for e in env_limits_lower):
        if proposal.water_need_level != "low":
            env_penalty += 15.0
            weaknesses.append("محدودیت اقلیمی خشکسالی با نیاز آبی طرح همخوانی کامل ندارد.")
            risks.append({"type": "environmental", "severity": "high", "detail": "منطقه دارای محدودیت خشکسالی ثبت‌شده است."})
    if any("protected" in e or "حفاظت" in e or "تالاب" in e for e in env_limits_lower):
        env_penalty += 12.0
        risks.append({"type": "regulatory_environmental", "severity": "medium", "detail": "نیاز به اخذ مجوز محیط‌زیست در پهنه حفاظت‌شده."})

    resource_fit = _clamp(0.55 * base_sector_cap + 0.45 * water_base - water_penalty - env_penalty)
    if resource_fit >= 72:
        strengths.append(f"ظرفیت بخش {proposal.sector} ({base_sector_cap:.0f}/100) و وضعیت منابع آب ({village.water_status}) تناسب مطلوبی با طرح دارد.")
    elif resource_fit < 45:
        weaknesses.append(f"تناسب منابع و آب برای طرح {proposal.sector} در روستای {village.name} ضعیف است (نیاز آبی: {proposal.water_need_level}، وضعیت آب: {village.water_status}).")
        complementary_needs.append("تغییر الگوی کشت/فناوری به سامانه کم‌مصرف و بازچرخانی آب")

    # 2. Infrastructure fit
    req_infra = _INFRA_MIN_REQUIRED[proposal.infrastructure_need_level]
    infra_gap = village.infrastructure_score - req_infra
    infrastructure_fit = _clamp(70.0 + infra_gap * 0.85)
    if infrastructure_fit >= 75:
        strengths.append(f"زیرساخت روستا ({village.infrastructure_score:.0f}/100) پاسخگوی نیاز {proposal.infrastructure_need_level} طرح است.")
    elif infrastructure_fit < 50:
        weaknesses.append(f"شکاف زیرساختی وجود دارد (امتیاز زیرساخت {village.infrastructure_score:.0f} در برابر حداقل موردنیاز {req_infra:.0f}).")
        complementary_needs.append("بهسازی جاده دسترسی، برق پایدار یا زیرساخت مخابراتی پیش از اجرا")

    # 3. Market fit & workforce alignment
    req_market = _MARKET_MIN_REQUIRED[proposal.target_market]
    market_gap = village.market_access_score - req_market
    workforce = village.workforce_count if village.workforce_count is not None else max(20, int(village.population * 0.38))
    job_ratio = proposal.expected_jobs / max(1, workforce)
    labor_fit = 90.0 if job_ratio <= 0.35 else _clamp(90.0 - (job_ratio - 0.35) * 120.0, 25.0, 90.0)
    market_fit = _clamp(0.75 * (70.0 + market_gap * 0.85) + 0.25 * labor_fit)
    if market_fit >= 72:
        strengths.append(f"دسترسی به بازار ({village.market_access_score:.0f}/100) و نیروی کار محلی ({workforce} نفر) از بازار هدف {proposal.target_market} پشتیبانی می‌کند.")
    elif market_fit < 50:
        weaknesses.append(f"دسترسی بازار ({village.market_access_score:.0f}/100) برای بازار هدف {proposal.target_market} کافی نیست.")
        recommendations.append("انعقاد قرارداد پیش‌فروش یا اتصال به تعاونی توزیع استانی پیش از راه‌اندازی.")

    # 4. Budget efficiency & governance threshold (OD-02)
    cost_per_job_million = (proposal.budget_irr / 1_000_000.0) / max(1, proposal.expected_jobs)
    # Typical rural job creation benchmark: <= 600M IRR/job very efficient; > 2500M IRR/job low efficiency
    if cost_per_job_million <= 600:
        budget_efficiency = 90.0
    elif cost_per_job_million <= 1500:
        budget_efficiency = 75.0 - (cost_per_job_million - 600) * 0.02
    else:
        budget_efficiency = _clamp(57.0 - (cost_per_job_million - 1500) * 0.015, 20.0, 57.0)

    if proposal.budget_irr > settings.holding_budget_threshold_irr:
        risks.append(
            {
                "type": "governance_threshold",
                "severity": "medium",
                "detail": (
                    f"بودجه طرح ({proposal.budget_irr:,.0f} ریال) بالاتر از آستانه "
                    f"{settings.holding_budget_threshold_irr:,.0f} ریال است و مطابق OD-02 نیازمند تصویب هیئت‌مدیره هلدینگ است."
                ),
            }
        )
        recommendations.append("ارسال پرونده طرح برای تصویب هیئت‌مدیره هلدینگ پس از تایید کمیته فنی شرکت تابعه.")

    # 5. Execution risk (0 = minimal risk, 100 = critical risk)
    execution_risk = 22.0
    if proposal.timeline_months < 6 and proposal.budget_irr > 3_000_000_000:
        execution_risk += 18.0
        risks.append({"type": "schedule", "severity": "high", "detail": "زمان‌بندی کمتر از ۶ ماه برای این حجم بودجه ریسک تاخیر دارد."})
    if village.social_readiness_score < 50:
        execution_risk += 18.0
        weaknesses.append("آمادگی اجتماعی و همراهی راهبر محلی پایین‌تر از حد مطلوب است.")
    if water_penalty >= 25:
        execution_risk += 22.0
    if infra_gap < -15:
        execution_risk += 15.0
    if village.existing_projects_count >= 5:
        execution_risk += 8.0
    execution_risk = _clamp(execution_risk, 5.0, 95.0)
    execution_readiness = 100.0 - execution_risk

    suitability_score = round(
        _clamp(
            0.32 * resource_fit
            + 0.20 * infrastructure_fit
            + 0.20 * market_fit
            + 0.13 * budget_efficiency
            + 0.15 * execution_readiness
        ),
        2,
    )

    success_probability = round(_clamp(suitability_score / 100.0 * 0.92 + 0.04, 0.05, 0.96), 3)

    # Confidence rises when optional dossier fields (water_score, workforce_count, sector_capacities) are explicitly provided.
    completeness_signals = [
        village.water_score is not None,
        village.workforce_count is not None,
        proposal.sector in village.sector_capacities,
        bool(proposal.description.strip()),
        bool(village.province_name.strip()),
    ]
    confidence = round(0.62 + 0.07 * sum(1 for ok in completeness_signals if ok), 3)

    if suitability_score >= 72:
        recommendations.insert(0, "طرح از نظر فنی و مکانی دارای تناسب بالا است؛ آماده بررسی نهایی توسط ناظر و مرجع مجاز انسانی.")
    elif suitability_score >= 50:
        recommendations.insert(0, "طرح مشروط به رفع گلوگاه‌های زیرساختی/منابع و تامین نیازهای مکمل قابل بازنگری است.")
    else:
        recommendations.insert(0, "اجرای طرح با مشخصات فعلی در این روستا توصیه نمی‌شود؛ تغییر فناوری یا انتخاب روستای جایگزین پیشنهاد می‌گردد.")

    breakdown = {
        "resource_fit": round(resource_fit, 2),
        "infrastructure_fit": round(infrastructure_fit, 2),
        "market_fit": round(market_fit, 2),
        "budget_efficiency": round(budget_efficiency, 2),
        "execution_risk": round(execution_risk, 2),
    }

    governance_notice = (
        "توجه حاکمیتی: این تحلیل صرفاً یک ارزیابی پشتیبان تصمیم (Decision Support) است و "
        "تصویب، رد یا تخصیص بودجه نهایی منحصراً بر عهده کاربر/مرجع انسانی مجاز در سامانه است."
    )

    return {
        "suitability_score": suitability_score,
        "score": suitability_score,
        "success_probability": success_probability,
        "confidence": confidence,
        "breakdown": breakdown,
        "suitability_breakdown": breakdown,
        "strengths": strengths or ["طرح با سبد چهارگانه بخش‌های گروه اقتصاد مردمی هم‌راستا است."],
        "weaknesses": weaknesses,
        "risks": risks,
        "complementary_needs": list(dict.fromkeys(complementary_needs)),
        "recommendations": recommendations,
        "sources": sources,
        "human_approval_required": True,
        "governance_notice": governance_notice,
        "uncertainty_note": (
            "امتیاز تناسب بر پایه داده‌های اظهارشده در پرونده روستا و طرح محاسبه شده است؛ "
            "راستی‌آزمایی میدانی ناظر پیش از تصمیم نهایی ضروری است."
        ),
        "is_demo": True,
    }
