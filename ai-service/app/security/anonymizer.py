"""PII and sensitive financial/contract identifier masking before external boundaries."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.observability import metrics

_DIGIT_TRANSLATION = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_IBAN_RE = re.compile(r"\bIR\s*[-]?\s*(?:\d[\s-]?){24}\b", re.IGNORECASE)
_BANK_CARD_RE = re.compile(r"(?<!\d)(?:\d{4}[\s-]?){3}\d{4}(?!\d)")
_MOBILE_RE = re.compile(r"(?<!\d)(?:\+98|0098|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}(?!\d)")
_LANDLINE_RE = re.compile(r"(?<!\d)0[1-8]\d[\s-]?\d{7,8}(?!\d)")
_LABELED_NATIONAL_ID_RE = re.compile(
    r"(?:کد\s*ملی|شماره\s*ملی|national[_\s-]*id)\s*[:：#-]?\s*(\d{10})\b",
    re.IGNORECASE,
)
_STANDALONE_10_DIGIT_RE = re.compile(r"(?<!\d)\d{10}(?!\d)")
_CONTRACT_ID_RE = re.compile(
    r"(?:(?:شماره|کد|شناسه)\s*قرارداد|قرارداد\s*(?:به\s*)?شماره|contract[_\s-]*(?:id|no|number))\s*[:：#-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{3,28})",
    re.IGNORECASE,
)
_BANK_ACCOUNT_RE = re.compile(
    r"(?:(?:شماره\s*حساب|حساب\s*(?:بانکی|به\s*شماره|شماره))|account[_\s-]*(?:no|number))\s*[:：#-]?\s*([\d\-]{6,22})",
    re.IGNORECASE,
)
_FINANCIAL_CONTRACT_AMOUNT_RE = re.compile(
    r"(?:مبلغ\s*(?:دقیق|کل)?\s*قرارداد|ارزش\s*قرارداد|contract\s*amount)\s*[:：]?\s*([\d,،.]+(?:\s*(?:ریال|تومان|میلیارد|میلیون|IRR))?)",
    re.IGNORECASE,
)


def _is_valid_iranian_national_id(code: str) -> bool:
    """Validate 10-digit Iranian national ID checksum."""
    if len(code) != 10 or not code.isdigit() or len(set(code)) == 1:
        return False
    check = int(code[9])
    total = sum(int(code[i]) * (10 - i) for i in range(9))
    remainder = total % 11
    return (remainder < 2 and check == remainder) or (remainder >= 2 and check == 11 - remainder)


@dataclass(frozen=True)
class AnonymizationResult:
    """Result of PII and financial identifier redaction."""

    anonymized_text: str
    redactions_count: int
    redacted_types: list[str]


def anonymize_for_external_llm(text: str) -> AnonymizationResult:
    """Strip/mask Iranian PII, contact details, bank accounts, and contract identifiers."""
    if not text:
        return AnonymizationResult(anonymized_text="", redactions_count=0, redacted_types=[])

    # Normalize Persian/Arabic digits so regex rules match uniformly.
    working = text.translate(_DIGIT_TRANSLATION)
    redacted_types: list[str] = []
    count = 0

    def _sub(pattern: re.Pattern[str], replacement: str, label: str, current: str) -> str:
        nonlocal count
        new_text, n = pattern.subn(replacement, current)
        if n > 0:
            count += n
            if label not in redacted_types:
                redacted_types.append(label)
        return new_text

    working = _sub(_EMAIL_RE, "[REDACTED_EMAIL]", "email", working)
    working = _sub(_IBAN_RE, "[REDACTED_IBAN]", "iban", working)
    working = _sub(_BANK_CARD_RE, "[REDACTED_BANK_CARD]", "bank_card", working)
    working = _sub(_MOBILE_RE, "[REDACTED_MOBILE]", "mobile_phone", working)
    working = _sub(_LANDLINE_RE, "[REDACTED_PHONE]", "landline_phone", working)
    working = _sub(_CONTRACT_ID_RE, "[REDACTED_CONTRACT_ID]", "contract_id", working)
    working = _sub(_BANK_ACCOUNT_RE, "[REDACTED_BANK_ACCOUNT]", "bank_account", working)
    working = _sub(
        _FINANCIAL_CONTRACT_AMOUNT_RE,
        "[REDACTED_CONTRACT_AMOUNT]",
        "contract_amount",
        working,
    )

    def _replace_labeled_nid(match: re.Match[str]) -> str:
        nonlocal count
        count += 1
        if "national_id" not in redacted_types:
            redacted_types.append("national_id")
        return match.group(0).replace(match.group(1), "[REDACTED_NATIONAL_ID]")

    working = _LABELED_NATIONAL_ID_RE.sub(_replace_labeled_nid, working)

    def _replace_standalone_nid(match: re.Match[str]) -> str:
        nonlocal count
        candidate = match.group(0)
        if _is_valid_iranian_national_id(candidate):
            count += 1
            if "national_id" not in redacted_types:
                redacted_types.append("national_id")
            return "[REDACTED_NATIONAL_ID]"
        return candidate

    working = _STANDALONE_10_DIGIT_RE.sub(_replace_standalone_nid, working)

    if count > 0:
        metrics.record_security_event(
            "pii_masked",
            {"redactions_count": count, "redacted_types": redacted_types},
        )

    return AnonymizationResult(
        anonymized_text=working,
        redactions_count=count,
        redacted_types=redacted_types,
    )


def anonymize_dict(payload: Any) -> Any:
    """Recursively anonymize all string fields inside a JSON-compatible object."""
    if isinstance(payload, str):
        return anonymize_for_external_llm(payload).anonymized_text
    if isinstance(payload, list):
        return [anonymize_dict(item) for item in payload]
    if isinstance(payload, dict):
        return {k: anonymize_dict(v) for k, v in payload.items()}
    return payload
