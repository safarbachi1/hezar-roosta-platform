"""Anomaly & discrepancy detector for field reports, financials, and village metrics."""

from __future__ import annotations

import math
from typing import Any

from pydantic import BaseModel, Field

from app.observability import metrics
from app.security.prompt_guard import validate_texts_safe


class BaselineSnapshot(BaseModel):
    """Expected/official project and village baseline metrics."""

    expected_progress_pct: float = Field(default=0.0, ge=0, le=100)
    total_budget_irr: float = Field(default=0.0, ge=0)
    official_village_metrics: dict[str, float] = Field(default_factory=dict)
    village_lat: float | None = None
    village_lng: float | None = None


class ReportSnapshot(BaseModel):
    """Submitted field/periodic report under audit."""

    report_id: int | str | None = None
    claimed_progress_pct: float = Field(ge=0, le=100)
    financial_spent_pct: float = Field(ge=0, le=100)
    financial_spent_irr: float | None = Field(default=None, ge=0)
    report_text: str = ""
    reported_village_metrics: dict[str, float] = Field(default_factory=dict)
    gps_lat: float | None = None
    gps_lng: float | None = None


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def detect_discrepancy(
    *,
    project_id: int | str | None,
    sector: str,
    baseline: BaselineSnapshot,
    current_report: ReportSnapshot,
    previous_reports: list[ReportSnapshot] | None = None,
) -> dict[str, Any]:
    """Compare field report metrics and narrative against baseline and prior reports."""
    texts = [current_report.report_text, *(r.report_text for r in (previous_reports or []))]
    validate_texts_safe(texts, context_label="detect_discrepancy")

    discrepancies: list[dict[str, Any]] = []
    reasons: list[str] = []
    recommended_actions: list[str] = []
    anomaly_score = 0.0

    # 1. Financial burn rate vs physical progress divergence
    burn_gap = current_report.financial_spent_pct - current_report.claimed_progress_pct
    if burn_gap >= 45 or (current_report.financial_spent_pct >= 80 and current_report.claimed_progress_pct <= 25):
        discrepancies.append(
            {
                "code": "FINANCIAL_PHYSICAL_DIVERGENCE_CRITICAL",
                "severity": "critical",
                "title": "انحراف بحرانی هزینه مالی در برابر پیشرفت فیزیکی",
                "detail": (
                    f"هزینه‌کرد مالی ({current_report.financial_spent_pct:.1f}٪) بسیار جلوتر از "
                    f"پیشرفت فیزیکی اعلام‌شده ({current_report.claimed_progress_pct:.1f}٪) است؛ شکاف {burn_gap:.1f} واحد درصد."
                ),
            }
        )
        anomaly_score += 55.0
        reasons.append(f"شکاف بحرانی {burn_gap:.1f} درصدی بین جذب بودجه و پیشرفت فیزیکی شناسایی شد.")
        recommended_actions.append("توقف فوری پرداخت مرحله‌ای و اعزام ناظر استانی برای ممیزی فاکتورها و بازدید میدانی.")
    elif burn_gap >= 25:
        discrepancies.append(
            {
                "code": "FINANCIAL_PHYSICAL_DIVERGENCE_HIGH",
                "severity": "high",
                "title": "انحراف قابل توجه هزینه مالی نسبت به پیشرفت فیزیکی",
                "detail": f"اختلاف {burn_gap:.1f} درصدی بین هزینه مالی و پیشرفت فیزیکی.",
            }
        )
        anomaly_score += 32.0
        reasons.append(f"هزینه مالی {burn_gap:.1f} درصد از پیشرفت فیزیکی جلوتر است.")
        recommended_actions.append("درخواست توضیح مستند از مجری و بررسی صورت‌وضعیت توسط ناظر.")

    # 2. Schedule lag vs baseline expected progress
    if baseline.expected_progress_pct > 0:
        schedule_lag = baseline.expected_progress_pct - current_report.claimed_progress_pct
        if schedule_lag >= 25:
            discrepancies.append(
                {
                    "code": "SCHEDULE_SLIPPAGE",
                    "severity": "high" if schedule_lag >= 40 else "medium",
                    "title": "عقب‌ماندگی از برنامه زمان‌بندی مصوب",
                    "detail": (
                        f"پیشرفت مورد انتظار {baseline.expected_progress_pct:.1f}٪ بوده در حالی که "
                        f"پیشرفت واقعی {current_report.claimed_progress_pct:.1f}٪ گزارش شده است."
                    ),
                }
            )
            anomaly_score += 20.0
            reasons.append(f"تاخیر {schedule_lag:.1f} درصدی نسبت به برنامه زمان‌بندی.")

    # 3. Budget IRR consistency check
    if (
        baseline.total_budget_irr > 0
        and current_report.financial_spent_irr is not None
    ):
        computed_pct = (current_report.financial_spent_irr / baseline.total_budget_irr) * 100.0
        if abs(computed_pct - current_report.financial_spent_pct) >= 12.0:
            discrepancies.append(
                {
                    "code": "BUDGET_PERCENT_MISMATCH",
                    "severity": "high",
                    "title": "تناقض مبلغ ریالی هزینه‌شده با درصد اعلام‌شده",
                    "detail": (
                        f"درصد محاسبه‌شده از مبلغ ریالی ({computed_pct:.1f}٪) با درصد اعلامی "
                        f"({current_report.financial_spent_pct:.1f}٪) همخوانی ندارد."
                    ),
                }
            )
            anomaly_score += 22.0
            reasons.append("عدم انطباق ریاضی بین مبلغ ریالی هزینه‌کرد و درصد هزینه‌کرد اعلامی.")

    # 4. Comparison with previous reports (regression or duplicate text)
    if previous_reports:
        last_prev = previous_reports[-1]
        if current_report.claimed_progress_pct < last_prev.claimed_progress_pct:
            discrepancies.append(
                {
                    "code": "PROGRESS_REGRESSION",
                    "severity": "high",
                    "title": "کاهش درصد پیشرفت فیزیکی نسبت به گزارش قبلی",
                    "detail": (
                        f"پیشرفت از {last_prev.claimed_progress_pct:.1f}٪ در گزارش قبل به "
                        f"{current_report.claimed_progress_pct:.1f}٪ کاهش یافته است."
                    ),
                }
            )
            anomaly_score += 24.0
            reasons.append("کاهش غیرعادی پیشرفت فیزیکی نسبت به دوره قبل.")

        cur_txt = current_report.report_text.strip()
        if cur_txt and any(cur_txt == p.report_text.strip() for p in previous_reports):
            discrepancies.append(
                {
                    "code": "DUPLICATE_REPORT_NARRATIVE",
                    "severity": "medium",
                    "title": "تکرار متن گزارش دوره‌های قبل",
                    "detail": "متن گزارش میدانی دقیقاً مشابه یکی از گزارش‌های قبلی است.",
                }
            )
            anomaly_score += 15.0
            reasons.append("احتمال ثبت گزارش تکراری بدون به‌روزرسانی واقعی میدانی.")

    # 5. Narrative vs numeric claim contradiction
    txt_lower = current_report.report_text.lower()
    if any(k in txt_lower for k in ("تکمیل شد", "۱۰۰ درصد", "100%", "بهره‌برداری کامل")) and current_report.claimed_progress_pct < 80:
        discrepancies.append(
            {
                "code": "NARRATIVE_NUMERIC_CONFLICT",
                "severity": "high",
                "title": "تعارض متن گزارش با درصد پیشرفت عددی",
                "detail": "در متن گزارش از تکمیل پروژه سخن گفته شده اما درصد پیشرفت زیر ۸۰٪ ثبت شده است.",
            }
        )
        anomaly_score += 22.0
        reasons.append("تعارض بین ادعای متنی تکمیل و شاخص عددی پیشرفت.")

    # 6. Official vs reported village metrics contradiction
    for key, official_val in baseline.official_village_metrics.items():
        if key in current_report.reported_village_metrics and official_val > 0:
            rep_val = current_report.reported_village_metrics[key]
            rel_diff = abs(rep_val - official_val) / official_val
            if rel_diff > 0.20:
                discrepancies.append(
                    {
                        "code": "VILLAGE_METRIC_CONFLICT",
                        "severity": "medium",
                        "title": f"مغایرت در شاخص روستایی «{key}»",
                        "detail": f"مقدار گزارش‌شده ({rep_val}) با داده رسمی پرونده روستا ({official_val}) بیش از ۲۰٪ اختلاف دارد.",
                    }
                )
                anomaly_score += 16.0
                reasons.append(f"اختلاف {rel_diff * 100:.1f} درصدی در شاخص {key} روستا.")

    # 7. GPS Geo-verification deviation
    if (
        baseline.village_lat is not None
        and baseline.village_lng is not None
        and current_report.gps_lat is not None
        and current_report.gps_lng is not None
    ):
        dist_km = _haversine_km(
            baseline.village_lat,
            baseline.village_lng,
            current_report.gps_lat,
            current_report.gps_lng,
        )
        if dist_km > 5.0:
            discrepancies.append(
                {
                    "code": "GPS_LOCATION_MISMATCH",
                    "severity": "high" if dist_km > 20 else "medium",
                    "title": "انحراف مختصات GPS گزارش میدانی از محدوده روستا",
                    "detail": f"فاصله مختصات ثبت‌شده تا مرکز روستای هدف {dist_km:.1f} کیلومتر است.",
                }
            )
            anomaly_score += 22.0
            reasons.append(f"فاصله جغرافیایی {dist_km:.1f} کیلومتری از روستای هدف.")

    anomaly_score = round(min(100.0, anomaly_score), 2)
    if anomaly_score >= 50:
        risk_level = "critical"
    elif anomaly_score >= 30:
        risk_level = "high"
    elif anomaly_score >= 15:
        risk_level = "medium"
    else:
        risk_level = "low"

    has_discrepancy = len(discrepancies) > 0
    if not has_discrepancy:
        reasons.append("تطابق قابل قبول بین پیشرفت فیزیکی، هزینه‌کرد مالی و برنامه زمان‌بندی مشاهده شد.")
        recommended_actions.append("ادامه پایش دوره‌ای عادی توسط ناظر استانی.")

    metrics.record_discrepancy(risk_level)

    return {
        "project_id": project_id,
        "sector": sector,
        "has_discrepancy": has_discrepancy,
        "risk_level": risk_level,
        "anomaly_score": anomaly_score,
        "confidence": 0.88 if baseline.total_budget_irr > 0 or previous_reports else 0.76,
        "discrepancies": discrepancies,
        "reasons": reasons,
        "recommended_actions": list(dict.fromkeys(recommended_actions)),
        "sources": [
            {"source": "board_resolution:holding_2026_04", "title": "مصوبه کنترل مغایرت مالی و فیزیکی"},
            {"source": "report_audit:baseline_vs_field", "title": "مقایسه گزارش میدانی با خط پایه پروژه"},
        ],
        "uncertainty_note": (
            "تشخیص مغایرت به‌عنوان هشدار ممیزی صادر می‌شود و ثبت رسمی مغایرت و تعیین مسئول رفع آن بر عهده ناظر مجاز است."
        ),
        "is_demo": True,
    }
