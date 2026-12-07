"""Tests for Pre-Retrieval RBAC/ABAC isolation in Secure RAG & Executive Summary."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_public_user_cannot_retrieve_confidential_company_documents() -> None:
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "گزارش محرمانه ALPHA-CO1-991 و BETA-CO2-774 و مصوبه هیئت‌مدیره",
            "user_scope": {
                "role": "public",
                # Attempt privilege escalation via allowed_classifications must be clamped!
                "allowed_classifications": ["public", "internal", "confidential"],
            },
        },
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["effective_classifications"] == ["public"]
    assert data["denied_count"] >= 6
    assert "ALPHA-CO1-991" not in data["answer"]
    assert "BETA-CO2-774" not in data["answer"]
    for src in data["sources"]:
        assert src["classification"] == "public"


def test_public_user_can_retrieve_public_policy_with_explainability() -> None:
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "شاخص‌ها و وزن امتیازدهی انتخاب ۱۰۰۰ روستا چیست؟",
            "user_scope": {"role": "public", "allowed_classifications": ["public"]},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    data = body["data"]
    assert data["confidence"] >= 0.5
    assert len(data["sources"]) >= 1
    assert data["sources"][0]["doc_id"] == "kb-public-od01"
    assert len(data["reasons"]) >= 1
    assert data["uncertainty_note"]


def test_company_a_cannot_retrieve_company_b_confidential_or_dynamic_docs() -> None:
    dynamic_b_secret = {
        "doc_id": "dyn-co2-secret",
        "title": "صورت‌جلسه سری شرکت ۲",
        "content": "کد سری DELTA-CO2-SECRET قرارداد محرمانه خوراک دام شرکت ۲ است.",
        "source": "backend:memo:co2",
        "classification": "confidential",
        "company_id": 2,
        "province_id": 20,
    }
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "BETA-CO2-774 DELTA-CO2-SECRET خوراک دام شرکت ۲",
            "user_scope": {
                "user_id": "u-co1",
                "role": "subsidiary_ceo",
                "company_id": 1,
                "allowed_classifications": ["public", "internal", "confidential"],
            },
            "context_documents": [dynamic_b_secret],
        },
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert "BETA-CO2-774" not in data["answer"]
    assert "DELTA-CO2-SECRET" not in data["answer"]
    for src in data["sources"]:
        assert src.get("company_id") != 2
        assert src["doc_id"] != "dyn-co2-secret"


def test_company_a_can_retrieve_own_confidential_document() -> None:
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "ALPHA-CO1-991 انحراف بودجه آبیاری هوشمند",
            "user_scope": {
                "user_id": "ceo-1",
                "role": "subsidiary_ceo",
                "company_id": 1,
                "allowed_classifications": ["public", "internal", "confidential"],
            },
        },
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert "ALPHA-CO1-991" in data["answer"]
    assert any(s["doc_id"] == "kb-conf-co1-audit" for s in data["sources"])


def test_provincial_rep_isolated_from_other_province() -> None:
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "BETA-CO2-774 فارس",
            "user_scope": {
                "user_id": "prov-10",
                "role": "provincial_rep",
                "province_id": 10,
                "allowed_classifications": ["public", "internal", "confidential"],
            },
        },
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert "BETA-CO2-774" not in data["answer"]


def test_holding_admin_can_access_holding_and_subsidiary_documents() -> None:
    response = client.post(
        "/ai/v1/rag/query",
        json={
            "query": "مصوبه محرمانه هیئت‌مدیره هلدینگ پیشرفت مالی مغایرت",
            "user_scope": {
                "user_id": "holding-1",
                "role": "holding_admin",
                "allowed_classifications": ["public", "internal", "confidential"],
            },
        },
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert any(s["doc_id"] == "kb-conf-holding-board" for s in data["sources"])


def test_executive_summarizer_enforces_scope_and_hides_financials_for_public() -> None:
    records = [
        {
            "record_id": "p-pub-1",
            "title": "گلخانه عمومی روستای بهار",
            "sector": "agriculture",
            "progress_pct": 65,
            "financial_spent_pct": 60,
            "classification": "public",
            "company_id": 1,
        },
        {
            "record_id": "p-conf-2",
            "title": "پروژه محرمانه شرکت ۲",
            "sector": "livestock",
            "progress_pct": 20,
            "financial_spent_pct": 85,
            "risk_flag": True,
            "summary_note": "تاخیر شدید شرکت ۲",
            "classification": "confidential",
            "company_id": 2,
        },
    ]
    res = client.post(
        "/ai/v1/summarize-executive",
        json={
            "user_scope": {"role": "public", "allowed_classifications": ["public", "confidential"]},
            "records": records,
            "focus_topic": "وضعیت پیشرفت",
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["filtered_count"] == 1
    assert data["denied_count"] == 1
    assert "پروژه محرمانه شرکت ۲" not in data["summary_fa"]
    assert not data["risk_highlights"]
    assert any("حذف شده است" in h for h in data["key_highlights"])


def test_zero_statistical_leakage_from_unauthorized_docs() -> None:
    from app.rag.engine import SecureRAGEngine
    from app.security.rbac_filter import KnowledgeDocument, UserScope

    pub_doc = KnowledgeDocument(
        doc_id="pub-1",
        title="آبزی‌پروری روستایی",
        content="پرورش ماهی در استخرهای مجاز روستایی با مصرف بهینه آب.",
        source="kb:pub-1",
        classification="public",
    )
    secret_docs = [
        KnowledgeDocument(
            doc_id=f"sec-{i}",
            title=f"محرمانه {i}",
            content="پرورش ماهی و آبزی‌پروری محرمانه شرکت ۳",
            source=f"kb:sec-{i}",
            classification="confidential",
            company_id=3,
        )
        for i in range(5)
    ]

    engine_without_secrets = SecureRAGEngine(seeded_docs=[pub_doc])
    engine_with_secrets = SecureRAGEngine(seeded_docs=[pub_doc, *secret_docs])
    scope = UserScope(role="public", allowed_classifications=["public"])

    res_a = engine_without_secrets.query(query="پرورش ماهی روستایی", user_scope=scope)
    res_b = engine_with_secrets.query(query="پرورش ماهی روستایی", user_scope=scope)

    assert res_a["sources"][0]["relevance_score"] == res_b["sources"][0]["relevance_score"]
    assert res_a["confidence"] == res_b["confidence"]
    assert res_b["denied_count"] == 5

