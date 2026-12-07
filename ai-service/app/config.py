"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for the AI service."""

    service_name: str
    service_version: str
    log_level: str
    internal_token: str
    external_llm_enabled: bool
    external_llm_endpoint: str
    external_llm_model: str
    external_llm_api_key: str
    external_llm_timeout_seconds: float
    holding_budget_threshold_irr: int


def get_settings() -> Settings:
    """Read settings dynamically from environment variables."""
    return Settings(
        service_name=os.getenv("AI_SERVICE_NAME", "hezar-roosta-ai"),
        service_version=os.getenv("AI_SERVICE_VERSION", "1.0.0"),
        log_level=os.getenv("AI_LOG_LEVEL", "INFO"),
        internal_token=os.getenv("AI_INTERNAL_TOKEN", ""),
        external_llm_enabled=_parse_bool(os.getenv("AI_EXTERNAL_LLM_ENABLED"), False),
        external_llm_endpoint=os.getenv("AI_EXTERNAL_LLM_ENDPOINT", ""),
        external_llm_model=os.getenv("AI_EXTERNAL_LLM_MODEL", ""),
        external_llm_api_key=os.getenv("AI_EXTERNAL_LLM_API_KEY", ""),
        external_llm_timeout_seconds=float(os.getenv("AI_EXTERNAL_LLM_TIMEOUT_SECONDS", "15")),
        holding_budget_threshold_irr=int(
            os.getenv("AI_HOLDING_BUDGET_THRESHOLD_IRR", "5000000000")
        ),
    )
