"""FastAPI entrypoint for the Hezar Roosta AI & Secure RAG microservice."""

from __future__ import annotations

import hmac
import time
import uuid
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse

from app.analyzers.discrepancy_detector import detect_discrepancy
from app.analyzers.executive_summarizer import summarize_executive
from app.analyzers.feedback_analyzer import analyze_feedback
from app.analyzers.project_evaluator import evaluate_project
from app.config import get_settings
from app.observability import metrics
from app.rag.engine import rag_engine
from app.schemas import (
    AnalyzeFeedbackRequest,
    ApiResponse,
    DetectDiscrepancyRequest,
    EvaluateProjectRequest,
    RagQueryRequest,
    SummarizeExecutiveRequest,
)
from app.security.prompt_guard import PromptInjectionError

app = FastAPI(
    title="Hezar Roosta AI & Secure RAG Service",
    version="1.0.0",
    description="Permission-enforced Secure RAG and explainable analytics for Hezar Roosta.",
)


@app.middleware("http")
async def metrics_and_request_id_middleware(request: Request, call_next: Any) -> Response:
    """Measure request latency and emit Prometheus HTTP metrics."""
    start = time.perf_counter()
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    request.state.request_id = request_id
    response = await call_next(request)
    duration = time.perf_counter() - start
    metrics.record_http_request(
        endpoint=request.url.path,
        method=request.method,
        status=response.status_code,
        duration_s=duration,
    )
    response.headers["X-Request-ID"] = request_id
    return response


def verify_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    """Enforce internal shared token when AI_INTERNAL_TOKEN is configured."""
    expected = get_settings().internal_token
    if not expected:
        return
    if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        metrics.record_security_event("unauthorized_internal_token", {})
        raise HTTPException(
            status_code=401,
            detail={
                "code": "UNAUTHORIZED_INTERNAL_TOKEN",
                "message": "توکن داخلی سرویس هوش مصنوعی نامعتبر یا مفقود است.",
                "details": {},
            },
        )


@app.exception_handler(PromptInjectionError)
async def prompt_injection_exception_handler(
    _request: Request, exc: PromptInjectionError
) -> JSONResponse:
    """Return standard API_CONTRACT_V1 error envelope when prompt injection is blocked."""
    return JSONResponse(
        status_code=400,
        content={
            "success": False,
            "error": {
                "code": "PROMPT_INJECTION_DETECTED",
                "message": exc.result.message_fa,
                "details": {
                    "risk_level": exc.result.risk_level,
                    "matched_categories": exc.result.matched_categories,
                },
            },
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    """Normalize HTTPException into API_CONTRACT_V1 error format."""
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        error_body = exc.detail
    else:
        error_body = {
            "code": f"HTTP_{exc.status_code}",
            "message": str(exc.detail),
            "details": {},
        }
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": error_body},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Normalize Pydantic request validation errors into API_CONTRACT_V1 format."""
    return JSONResponse(
        status_code=422,
        content={
            "success": False,
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "ساختار داده‌های ورودی معتبر نیست.",
                "details": {"errors": exc.errors()},
            },
        },
    )


def _build_meta(request: Request, is_demo: bool = True) -> dict[str, Any]:
    settings = get_settings()
    return {
        "request_id": getattr(request.state, "request_id", str(uuid.uuid4())),
        "service": settings.service_name,
        "version": settings.service_version,
        "is_demo": is_demo,
    }


@app.get("/health")
def health() -> dict[str, Any]:
    """Liveness and configuration readiness endpoint."""
    settings = get_settings()
    return {
        "success": True,
        "status": "ok",
        "service": settings.service_name,
        "version": settings.service_version,
        "external_llm_enabled": settings.external_llm_enabled,
        "indexed_documents": rag_engine.seeded_count,
    }


@app.get("/metrics")
def prometheus_metrics() -> PlainTextResponse:
    """Expose Prometheus text exposition format 0.0.4 metrics."""
    return PlainTextResponse(
        content=metrics.render_prometheus(),
        media_type="text/plain; version=0.0.4; charset=utf-8",
    )


@app.post(
    "/ai/v1/evaluate-project",
    response_model=ApiResponse,
    dependencies=[Depends(verify_internal_token)],
)
def api_evaluate_project(payload: EvaluateProjectRequest, request: Request) -> ApiResponse:
    """Evaluate suitability of a project proposal against a village dossier."""
    result = evaluate_project(payload.proposal, payload.village)
    return ApiResponse(
        success=True,
        data=result,
        meta=_build_meta(request, is_demo=bool(result.get("is_demo", True))),
    )


@app.post(
    "/ai/v1/rag/query",
    response_model=ApiResponse,
    dependencies=[Depends(verify_internal_token)],
)
def api_rag_query(payload: RagQueryRequest, request: Request) -> ApiResponse:
    """Execute pre-filtered Secure RAG query with prompt injection guard."""
    result = rag_engine.query(
        query=payload.query,
        user_scope=payload.user_scope,
        context_documents=payload.context_documents,
        top_k=payload.top_k,
    )
    return ApiResponse(
        success=True,
        data=result,
        meta=_build_meta(request, is_demo=bool(result.get("is_demo", True))),
    )


@app.post(
    "/ai/v1/detect-discrepancy",
    response_model=ApiResponse,
    dependencies=[Depends(verify_internal_token)],
)
def api_detect_discrepancy(payload: DetectDiscrepancyRequest, request: Request) -> ApiResponse:
    """Detect anomalies and discrepancies between field reports and project baseline."""
    result = detect_discrepancy(
        project_id=payload.project_id,
        sector=payload.sector,
        baseline=payload.baseline,
        current_report=payload.current_report,
        previous_reports=payload.previous_reports,
    )
    return ApiResponse(
        success=True,
        data=result,
        meta=_build_meta(request, is_demo=bool(result.get("is_demo", True))),
    )


@app.post(
    "/ai/v1/analyze-feedback",
    response_model=ApiResponse,
    dependencies=[Depends(verify_internal_token)],
)
def api_analyze_feedback(payload: AnalyzeFeedbackRequest, request: Request) -> ApiResponse:
    """Analyze public feedback sentiment, category, urgency, and subsidiary routing."""
    result = analyze_feedback(
        payload.text,
        province_name=payload.province_name,
        village_name=payload.village_name,
    )
    return ApiResponse(
        success=True,
        data=result,
        meta=_build_meta(request, is_demo=bool(result.get("is_demo", True))),
    )


@app.post(
    "/ai/v1/summarize-executive",
    response_model=ApiResponse,
    dependencies=[Depends(verify_internal_token)],
)
def api_summarize_executive(payload: SummarizeExecutiveRequest, request: Request) -> ApiResponse:
    """Generate role-scoped executive summary with RBAC/ABAC pre-filtering."""
    result = summarize_executive(
        user_scope=payload.user_scope,
        records=payload.records,
        focus_topic=payload.focus_topic,
    )
    return ApiResponse(
        success=True,
        data=result,
        meta=_build_meta(request, is_demo=bool(result.get("is_demo", True))),
    )
