"""Tests for /health, /metrics Prometheus output, and optional internal token guard."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["status"] == "ok"
    assert body["external_llm_enabled"] is False
    assert body["indexed_documents"] >= 10


def test_metrics_prometheus_exposition() -> None:
    client.get("/health")
    response = client.get("/metrics")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    text = response.text
    assert "# HELP ai_http_requests_total" in text
    assert "# TYPE ai_http_requests_total counter" in text
    assert 'endpoint="/health"' in text


def test_internal_token_enforced_when_configured(monkeypatch) -> None:
    monkeypatch.setenv("AI_INTERNAL_TOKEN", "super-secret-internal-token")
    payload = {"text": "پروژه گلخانه در روستای ما عالی اجرا شد و تشکر می‌کنیم."}

    unauth = client.post("/ai/v1/analyze-feedback", json=payload)
    assert unauth.status_code == 401
    assert unauth.json()["success"] is False
    assert unauth.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_TOKEN"

    wrong = client.post(
        "/ai/v1/analyze-feedback",
        json=payload,
        headers={"X-Internal-Token": "wrong-token"},
    )
    assert wrong.status_code == 401

    ok = client.post(
        "/ai/v1/analyze-feedback",
        json=payload,
        headers={"X-Internal-Token": "super-secret-internal-token"},
    )
    assert ok.status_code == 200
    assert ok.json()["success"] is True
