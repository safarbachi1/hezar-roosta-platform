"""In-memory Prometheus metrics registry and structured security event logger."""

from __future__ import annotations

import json
import logging
from collections import defaultdict
from threading import Lock
from typing import Any

logger = logging.getLogger("hezar_roosta_ai.security")


def _escape_label(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


class MetricsRegistry:
    """Thread-safe Prometheus text exposition metrics collector."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._http_requests: dict[tuple[str, str, str], int] = defaultdict(int)
        self._http_duration_sum: dict[str, float] = defaultdict(float)
        self._http_duration_count: dict[str, int] = defaultdict(int)
        self._security_events: dict[str, int] = defaultdict(int)
        self._rag_queries: dict[str, int] = defaultdict(int)
        self._rag_filtered_docs: int = 0
        self._evaluations: dict[str, int] = defaultdict(int)
        self._discrepancies: dict[str, int] = defaultdict(int)
        self._feedbacks: dict[str, int] = defaultdict(int)

    def record_http_request(self, endpoint: str, method: str, status: int, duration_s: float) -> None:
        with self._lock:
            self._http_requests[(endpoint, method, str(status))] += 1
            self._http_duration_sum[endpoint] += duration_s
            self._http_duration_count[endpoint] += 1

    def record_security_event(self, event_type: str, details: dict[str, Any] | None = None) -> None:
        with self._lock:
            self._security_events[event_type] += 1
        safe_details = details or {}
        logger.warning(
            "security_event %s",
            json.dumps({"event_type": event_type, **safe_details}, ensure_ascii=False),
        )

    def record_rag_query(self, role: str, denied_count: int) -> None:
        with self._lock:
            self._rag_queries[role] += 1
            self._rag_filtered_docs += max(0, denied_count)

    def record_evaluation(self, sector: str) -> None:
        with self._lock:
            self._evaluations[sector] += 1

    def record_discrepancy(self, risk_level: str) -> None:
        with self._lock:
            self._discrepancies[risk_level] += 1

    def record_feedback(self, sentiment: str) -> None:
        with self._lock:
            self._feedbacks[sentiment] += 1

    def render_prometheus(self) -> str:
        """Render all collected metrics in Prometheus text exposition format 0.0.4."""
        lines: list[str] = []
        with self._lock:
            lines.append("# HELP ai_http_requests_total Total HTTP requests handled by ai-service.")
            lines.append("# TYPE ai_http_requests_total counter")
            for (endpoint, method, status), count in sorted(self._http_requests.items()):
                lines.append(
                    f'ai_http_requests_total{{endpoint="{_escape_label(endpoint)}",'
                    f'method="{_escape_label(method)}",status="{_escape_label(status)}"}} {count}'
                )

            lines.append("# HELP ai_http_request_duration_seconds_sum Total HTTP latency in seconds.")
            lines.append("# TYPE ai_http_request_duration_seconds_sum counter")
            for endpoint, total in sorted(self._http_duration_sum.items()):
                lines.append(
                    f'ai_http_request_duration_seconds_sum{{endpoint="{_escape_label(endpoint)}"}} {total:.6f}'
                )

            lines.append("# HELP ai_http_request_duration_seconds_count Total timed HTTP requests.")
            lines.append("# TYPE ai_http_request_duration_seconds_count counter")
            for endpoint, count in sorted(self._http_duration_count.items()):
                lines.append(
                    f'ai_http_request_duration_seconds_count{{endpoint="{_escape_label(endpoint)}"}} {count}'
                )

            lines.append("# HELP ai_security_events_total Security events detected and enforced.")
            lines.append("# TYPE ai_security_events_total counter")
            for event_type, count in sorted(self._security_events.items()):
                lines.append(
                    f'ai_security_events_total{{event_type="{_escape_label(event_type)}"}} {count}'
                )

            lines.append("# HELP ai_rag_queries_total Total Secure RAG queries by caller role.")
            lines.append("# TYPE ai_rag_queries_total counter")
            for role, count in sorted(self._rag_queries.items()):
                lines.append(f'ai_rag_queries_total{{role="{_escape_label(role)}"}} {count}')

            lines.append("# HELP ai_rag_filtered_documents_total Documents blocked by pre-retrieval RBAC/ABAC.")
            lines.append("# TYPE ai_rag_filtered_documents_total counter")
            lines.append(f"ai_rag_filtered_documents_total {self._rag_filtered_docs}")

            lines.append("# HELP ai_evaluations_total Total project suitability evaluations by sector.")
            lines.append("# TYPE ai_evaluations_total counter")
            for sector, count in sorted(self._evaluations.items()):
                lines.append(f'ai_evaluations_total{{sector="{_escape_label(sector)}"}} {count}')

            lines.append("# HELP ai_discrepancies_detected_total Total discrepancy scans by risk level.")
            lines.append("# TYPE ai_discrepancies_detected_total counter")
            for risk_level, count in sorted(self._discrepancies.items()):
                lines.append(
                    f'ai_discrepancies_detected_total{{risk_level="{_escape_label(risk_level)}"}} {count}'
                )

            lines.append("# HELP ai_feedback_analyzed_total Total public feedbacks analyzed by sentiment.")
            lines.append("# TYPE ai_feedback_analyzed_total counter")
            for sentiment, count in sorted(self._feedbacks.items()):
                lines.append(
                    f'ai_feedback_analyzed_total{{sentiment="{_escape_label(sentiment)}"}} {count}'
                )

        return "\n".join(lines) + "\n"


metrics = MetricsRegistry()
