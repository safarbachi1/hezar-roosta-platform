"""Tests for explainable project evaluation, discrepancy detection, and feedback routing."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_project_evaluator_high_fit_vs_low_fit_and_human_governance() -> None:
    high_fit_payload = {
        "proposal": {
            "project_id": 101,
            "title": "گلخانه هیدروپونیک کم‌مصرف روستای سبز",
            "sector": "agriculture",
            "budget_irr": 4_200_000_000,
            "water_need_level": "low",
            "infrastructure_need_level": "medium",
            "target_market": "provincial",
            "timeline_months": 10,
            "expected_jobs": 14,
            "description": "اجرای گلخانه هوشمند با بازچرخانی آب و اتصال به بازار استان.",
        },
        "village": {
            "village_id": 1,
            "name": "دشت سبز",
            "province_name": "اصفهان",
            "population": 1200,
            "workforce_count": 420,
            "water_status": "abundant",
            "water_score": 88,
            "infrastructure_score": 82,
            "sector_capacities": {"agriculture": 90, "tourism": 50},
            "market_access_score": 84,
            "social_readiness_score": 85,
            "environmental_limits": [],
        },
    }
    high_res = client.post("/ai/v1/evaluate-project", json=high_fit_payload)
    assert high_res.status_code == 200
    high_data = high_res.json()["data"]
    assert high_data["suitability_score"] >= 75
    assert high_data["human_approval_required"] is True
    assert "انسانی" in high_data["governance_notice"]
    assert set(high_data["breakdown"].keys()) == {
        "resource_fit",
        "infrastructure_fit",
        "market_fit",
        "budget_efficiency",
        "execution_risk",
    }
    assert len(high_data["strengths"]) >= 1
    assert len(high_data["complementary_needs"]) >= 1
    assert len(high_data["sources"]) >= 1

    low_fit_payload = {
        "proposal": {
            "project_id": 102,
            "title": "پرورش ماهی پرمصرف آب در منطقه خشک",
            "sector": "fisheries",
            "budget_irr": 8_500_000_000,
            "water_need_level": "high",
            "infrastructure_need_level": "high",
            "target_market": "export",
            "timeline_months": 4,
            "expected_jobs": 3,
            "description": "احداث استخر پرورش ماهی در منطقه کم‌آب",
        },
        "village": {
            "village_id": 2,
            "name": "کویرآباد",
            "province_name": "یزد",
            "population": 300,
            "water_status": "critical",
            "water_score": 15,
            "infrastructure_score": 28,
            "sector_capacities": {"fisheries": 15},
            "market_access_score": 25,
            "social_readiness_score": 40,
            "environmental_limits": ["drought_zone"],
        },
    }
    low_res = client.post("/ai/v1/evaluate-project", json=low_fit_payload)
    assert low_res.status_code == 200
    low_data = low_res.json()["data"]
    assert low_data["suitability_score"] < 40
    assert high_data["suitability_score"] > low_data["suitability_score"] + 35
    assert low_data["success_probability"] < high_data["success_probability"]
    assert len(low_data["weaknesses"]) >= 2
    assert any(r["type"] == "governance_threshold" for r in low_data["risks"])


def test_discrepancy_detector_flags_90_budget_15_progress_as_critical() -> None:
    res = client.post(
        "/ai/v1/detect-discrepancy",
        json={
            "project_id": 55,
            "sector": "agriculture",
            "baseline": {
                "expected_progress_pct": 65.0,
                "total_budget_irr": 2_000_000_000,
                "official_village_metrics": {"active_wells": 4},
                "village_lat": 32.65,
                "village_lng": 51.67,
            },
            "current_report": {
                "report_id": 901,
                "claimed_progress_pct": 15.0,
                "financial_spent_pct": 90.0,
                "financial_spent_irr": 1_800_000_000,
                "report_text": "پروژه در مرحله تجهیز کارگاه است.",
                "reported_village_metrics": {"active_wells": 8},
                "gps_lat": 32.95,
                "gps_lng": 51.95,
            },
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["has_discrepancy"] is True
    assert data["risk_level"] == "critical"
    assert data["anomaly_score"] >= 50
    codes = {d["code"] for d in data["discrepancies"]}
    assert "FINANCIAL_PHYSICAL_DIVERGENCE_CRITICAL" in codes
    assert "SCHEDULE_SLIPPAGE" in codes
    assert "VILLAGE_METRIC_CONFLICT" in codes
    assert "GPS_LOCATION_MISMATCH" in codes


def test_discrepancy_detector_clean_report_passes() -> None:
    res = client.post(
        "/ai/v1/detect-discrepancy",
        json={
            "project_id": 56,
            "sector": "tourism",
            "baseline": {
                "expected_progress_pct": 50.0,
                "total_budget_irr": 1_000_000_000,
            },
            "current_report": {
                "claimed_progress_pct": 52.0,
                "financial_spent_pct": 48.0,
                "financial_spent_irr": 480_000_000,
                "report_text": "بازسازی اقامتگاه بوم‌گردی طبق برنامه ادامه دارد.",
            },
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["has_discrepancy"] is False
    assert data["risk_level"] == "low"
    assert data["anomaly_score"] == 0.0


def test_feedback_analyzer_sentiment_category_sla_and_routing() -> None:
    # Urgent transparency complaint with citizen mobile PII
    urgent_res = client.post(
        "/ai/v1/analyze-feedback",
        json={
            "text": "شکایت فوری درباره تخلف پیمانکار و مغایرت در بودجه پروژه؛ شماره من 09121112233 است.",
            "province_name": "خراسان رضوی",
            "village_name": "نسر",
        },
    )
    assert urgent_res.status_code == 200
    u_data = urgent_res.json()["data"]
    assert u_data["sentiment"] == "urgent"
    assert u_data["category"] == "transparency"
    assert u_data["suggested_sla_hours"] == 24
    assert u_data["urgency_score"] >= 0.72
    assert u_data["pii_redacted"] is True
    assert "09121112233" not in u_data["sanitized_excerpt"]

    # Livestock negative feedback -> Company 2
    livestock_res = client.post(
        "/ai/v1/analyze-feedback",
        json={"text": "مشکل کمبود علوفه و تاخیر در دامداری روستای ما باعث نارضایتی شده است."},
    )
    assert livestock_res.status_code == 200
    l_data = livestock_res.json()["data"]
    assert l_data["sentiment"] == "negative"
    assert l_data["category"] == "livestock"
    assert l_data["suggested_company"]["company_id"] == 2

    # Positive tourism feedback -> Company 4 & 168h SLA
    pos_res = client.post(
        "/ai/v1/analyze-feedback",
        json={"text": "از راه‌اندازی اقامتگاه بوم‌گردی و اشتغال جوانان روستا بسیار سپاسگزاریم، عالی بود."},
    )
    assert pos_res.status_code == 200
    p_data = pos_res.json()["data"]
    assert p_data["sentiment"] == "positive"
    assert p_data["category"] == "tourism"
    assert p_data["suggested_company"]["company_id"] == 4
    assert p_data["suggested_sla_hours"] == 168
