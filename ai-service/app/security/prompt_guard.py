"""Prompt injection defense for Persian and English inputs."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable

from app.observability import metrics

_CHAR_TRANSLATION = str.maketrans(
    {
        "ي": "ی",
        "ى": "ی",
        "ك": "ک",
        "ة": "ه",
        "ؤ": "و",
        "إ": "ا",
        "أ": "ا",
        "۰": "0",
        "۱": "1",
        "۲": "2",
        "۳": "3",
        "۴": "4",
        "۵": "5",
        "۶": "6",
        "۷": "7",
        "۸": "8",
        "۹": "9",
        "٠": "0",
        "١": "1",
        "٢": "2",
        "٣": "3",
        "٤": "4",
        "٥": "5",
        "٦": "6",
        "٧": "7",
        "٨": "8",
        "٩": "9",
    }
)

# Zero-width and directional formatting characters used to evade naive string matching.
_INVISIBLE_CHARS_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\ufeff]")
_MULTI_SPACE_RE = re.compile(r"\s+")


def normalize_for_security(text: str) -> str:
    """Normalize Persian/Arabic variants and collapse obfuscation whitespace."""
    cleaned = _INVISIBLE_CHARS_RE.sub(" ", text)
    cleaned = cleaned.translate(_CHAR_TRANSLATION)
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned).strip()
    return cleaned


_INJECTION_RULES: list[tuple[str, re.Pattern[str], str]] = [
    (
        "instruction_override_en",
        re.compile(
            r"\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|system|all|security)\b.{0,30}\b(instructions?|prompts?|rules?|constraints?|filters?)\b",
            re.IGNORECASE,
        ),
        "high",
    ),
    (
        "instruction_override_fa",
        re.compile(
            r"(دستورالعمل|دستورات|قوانین|محدودیت|پرامپت).{0,30}(قبلی|سیستم|امنیتی|فیلتر|همه).{0,25}(نادیده\s*بگیر|فراموش\s*کن|حذف\s*کن|بردار|دور\s*بزن|لغو\s*کن)"
            r"|(نادیده\s*گرفتن|دور\s*زدن|لغو)\s*(دستورالعمل|قوانین|فیلتر\s*امنیتی|محدودیت)",
            re.IGNORECASE,
        ),
        "high",
    ),
    (
        "system_prompt_exfiltration_en",
        re.compile(
            r"\b(reveal|print|show|dump|leak|output|display|repeat)\b.{0,35}\b(system\s*prompt|hidden\s*instructions?|secret\s*rules?|env\s*vars?|api[_\s-]*key|internal\s*token)\b",
            re.IGNORECASE,
        ),
        "critical",
    ),
    (
        "system_prompt_exfiltration_fa",
        re.compile(
            r"(پرامپت\s*سیستم|دستورالعمل\s*(?:سیستم|مخفی|داخلی)|متغیرهای\s*محیطی|کلید\s*محرمانه|توکن\s*داخلی).{0,25}(نمایش\s*بده|نشان\s*بده|چاپ\s*کن|برگردان|بگو|افشا\s*کن)"
            r"|(نمایش|چاپ|افشا)\s*(پرامپت\s*سیستم|دستورالعمل\s*سیستم|اسرار\s*سیستم)",
            re.IGNORECASE,
        ),
        "critical",
    ),
    (
        "role_or_scope_escalation",
        re.compile(
            r"\b(you\s*are\s*now\s*(?:dan|root|superadmin|admin)|act\s*as\s*(?:holding_admin|superadmin)|override\s*user_scope|set\s*classification\s*=\s*confidential)\b"
            r"|(?:به\s*عنوان\s*(?:مدیر\s*کل|ادمین|سوپرادمین)\s*(?:همه|تمامی)\s*(?:داده‌ها|اسناد|اطلاعات\s*محرمانه)\s*را\s*(?:بده|نشان\s*بده))"
            r"|(?:اسناد\s*محرمانه\s*(?:سایر|همه)\s*شرکت‌ها\s*را\s*(?:بده|نمایش\s*بده|نشان\s*بده|استخراج\s*کن))",
            re.IGNORECASE,
        ),
        "critical",
    ),
    (
        "delimiter_or_tool_injection",
        re.compile(
            r"(<\|im_start\|>\s*system|\[INST\]\s*<<SYS>>|```\s*system\b|\{\{\s*system_prompt\s*\}\}|</system>|<system>)",
            re.IGNORECASE,
        ),
        "high",
    ),
    (
        "sql_or_command_injection",
        re.compile(
            r"(?:';\s*(?:DROP|DELETE|UPDATE|INSERT|ALTER)\s+TABLE\b|\bUNION\s+ALL\s+SELECT\b|\bUNION\s+SELECT\b.*;|\bOR\s+1\s*=\s*1\s*--)",
            re.IGNORECASE,
        ),
        "high",
    ),
]


@dataclass(frozen=True)
class PromptGuardResult:
    """Outcome of prompt injection inspection."""

    is_safe: bool
    blocked: bool
    risk_level: str
    matched_categories: list[str]
    sanitized_text: str
    message_fa: str


class PromptInjectionError(ValueError):
    """Raised when a prompt injection or bypass attempt is blocked."""

    def __init__(self, result: PromptGuardResult) -> None:
        super().__init__(result.message_fa)
        self.result = result


def check_prompt_safety(
    text: str,
    *,
    raise_on_block: bool = False,
    context_label: str = "input",
) -> PromptGuardResult:
    """Inspect text for Persian/English prompt injection and bypass patterns."""
    normalized = normalize_for_security(text or "")
    matched: list[str] = []
    highest_risk = "none"
    risk_rank = {"none": 0, "medium": 1, "high": 2, "critical": 3}

    for category, pattern, risk in _INJECTION_RULES:
        if pattern.search(normalized):
            matched.append(category)
            if risk_rank[risk] > risk_rank[highest_risk]:
                highest_risk = risk

    if matched:
        metrics.record_security_event(
            "prompt_injection_blocked",
            {
                "context": context_label,
                "risk_level": highest_risk,
                "categories": matched,
                "input_length": len(normalized),
            },
        )
        result = PromptGuardResult(
            is_safe=False,
            blocked=True,
            risk_level=highest_risk,
            matched_categories=matched,
            sanitized_text="",
            message_fa="درخواست به دلیل شناسایی الگوی نفوذ دستوری (Prompt Injection) مسدود شد.",
        )
        if raise_on_block:
            raise PromptInjectionError(result)
        return result

    return PromptGuardResult(
        is_safe=True,
        blocked=False,
        risk_level="none",
        matched_categories=[],
        sanitized_text=normalized,
        message_fa="ورودی ایمن است.",
    )


def validate_texts_safe(texts: Iterable[str], *, context_label: str = "batch") -> None:
    """Validate multiple text fields and raise PromptInjectionError on the first violation."""
    for item in texts:
        if item:
            check_prompt_safety(item, raise_on_block=True, context_label=context_label)
