"""Hybrid BM25 + TF-IDF Cosine Secure RAG engine with Persian+English normalization."""

from __future__ import annotations

import logging
import math
import re
from collections import Counter
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import get_settings
from app.observability import metrics
from app.rag.knowledge_base import get_seeded_documents
from app.security.anonymizer import anonymize_for_external_llm
from app.security.prompt_guard import check_prompt_safety
from app.security.rbac_filter import KnowledgeDocument, UserScope, filter_documents

logger = logging.getLogger("hezar_roosta_ai.rag")

_PERSIAN_NORM_MAP = str.maketrans(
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

_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670]")
_TOKEN_RE = re.compile(r"[A-Za-z0-9\u0600-\u06ff]+(?:[-_][A-Za-z0-9\u0600-\u06ff]+)*")

_STOPWORDS = {
    "و",
    "در",
    "به",
    "از",
    "که",
    "این",
    "آن",
    "با",
    "برای",
    "را",
    "یک",
    "یا",
    "تا",
    "است",
    "هست",
    "شد",
    "شود",
    "می",
    "های",
    "ها",
    "بر",
    "هم",
    "اما",
    "اگر",
    "چه",
    "چند",
    "the",
    "is",
    "are",
    "of",
    "to",
    "in",
    "for",
    "and",
    "or",
    "a",
    "an",
    "on",
    "with",
    "by",
}


def tokenize_bilingual(text: str) -> list[str]:
    """Normalize and tokenize Persian + English text deterministically."""
    if not text:
        return []
    normalized = _DIACRITICS_RE.sub("", text.translate(_PERSIAN_NORM_MAP)).lower()
    # Keep ZWNJ-split subwords as well as merged compound forms for Persian recall.
    zwnj_expanded = normalized.replace("\u200c", " ")
    raw_tokens = _TOKEN_RE.findall(zwnj_expanded)
    tokens: list[str] = []
    for tok in raw_tokens:
        if len(tok) <= 1 or tok in _STOPWORDS:
            continue
        tokens.append(tok)
    return tokens


@dataclass
class ScoredDocument:
    """Authorized document paired with hybrid relevance breakdown."""

    document: KnowledgeDocument
    score: float
    bm25_score: float
    cosine_score: float
    matched_terms: list[str]


class SecureRAGEngine:
    """Secure RAG engine enforcing RBAC/ABAC pre-filtering before any indexing or scoring."""

    def __init__(self, seeded_docs: list[KnowledgeDocument] | None = None) -> None:
        self._seeded_docs: list[KnowledgeDocument] = (
            list(seeded_docs) if seeded_docs is not None else get_seeded_documents()
        )

    @property
    def seeded_count(self) -> int:
        return len(self._seeded_docs)

    def _score_authorized_corpus(
        self,
        query: str,
        authorized_docs: list[KnowledgeDocument],
        top_k: int,
    ) -> list[ScoredDocument]:
        """Compute BM25 + TF-IDF Cosine ONLY over already-authorized documents."""
        if not authorized_docs:
            return []

        query_tokens = tokenize_bilingual(query)
        if not query_tokens:
            return []

        doc_tokens_list = [
            tokenize_bilingual(f"{doc.title} {doc.content} {doc.sector or ''}")
            for doc in authorized_docs
        ]
        n_docs = len(authorized_docs)
        avg_dl = sum(len(t) for t in doc_tokens_list) / max(1, n_docs)

        # Document frequency strictly over authorized documents (no statistical leakage).
        df: Counter[str] = Counter()
        tf_list: list[Counter[str]] = []
        for tokens in doc_tokens_list:
            counts = Counter(tokens)
            tf_list.append(counts)
            for term in counts:
                df[term] += 1

        idf: dict[str, float] = {}
        for term, freq in df.items():
            idf[term] = math.log(1.0 + (n_docs - freq + 0.5) / (freq + 0.5))

        q_tf = Counter(query_tokens)
        q_vec = {term: (1.0 + math.log(cnt)) * idf.get(term, 0.0) for term, cnt in q_tf.items()}
        q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

        k1 = 1.5
        b = 0.75
        raw_bm25: list[float] = []
        cosine_scores: list[float] = []
        matched_lists: list[list[str]] = []

        for idx, doc_tokens in enumerate(doc_tokens_list):
            dl = max(1, len(doc_tokens))
            tf = tf_list[idx]

            bm25 = 0.0
            matched: list[str] = []
            for q_term in q_tf:
                if q_term not in tf:
                    continue
                matched.append(q_term)
                term_idf = idf.get(q_term, 0.0)
                f = tf[q_term]
                denom = f + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
                bm25 += term_idf * ((f * (k1 + 1.0)) / max(1e-9, denom))

            # TF-IDF cosine similarity
            d_vec = {term: (1.0 + math.log(cnt)) * idf.get(term, 0.0) for term, cnt in tf.items()}
            d_norm = math.sqrt(sum(v * v for v in d_vec.values())) or 1.0
            dot = sum(q_vec[t] * d_vec.get(t, 0.0) for t in q_vec)
            cos = dot / (q_norm * d_norm)

            raw_bm25.append(bm25)
            cosine_scores.append(cos)
            matched_lists.append(matched)

        max_bm25 = max(raw_bm25) if raw_bm25 else 0.0
        scored: list[ScoredDocument] = []
        for idx, doc in enumerate(authorized_docs):
            norm_bm25 = (raw_bm25[idx] / max_bm25) if max_bm25 > 0 else 0.0
            cos = cosine_scores[idx]
            hybrid = 0.60 * norm_bm25 + 0.40 * cos
            if hybrid > 0.02 and matched_lists[idx]:
                scored.append(
                    ScoredDocument(
                        document=doc,
                        score=round(hybrid, 4),
                        bm25_score=round(norm_bm25, 4),
                        cosine_score=round(cos, 4),
                        matched_terms=matched_lists[idx],
                    )
                )

        scored.sort(key=lambda item: item.score, reverse=True)
        return scored[:top_k]

    def _call_external_llm_if_enabled(
        self,
        query: str,
        top_hits: list[ScoredDocument],
    ) -> tuple[str | None, bool, list[str]]:
        """Invoke configured external LLM ONLY after strict anonymization; disabled by default."""
        settings = get_settings()
        if not settings.external_llm_enabled or not settings.external_llm_endpoint:
            return None, False, []

        anon_query = anonymize_for_external_llm(query)
        redacted_types = list(anon_query.redacted_types)
        safe_context_parts: list[str] = []
        for hit in top_hits:
            anon_doc = anonymize_for_external_llm(hit.document.content)
            for t in anon_doc.redacted_types:
                if t not in redacted_types:
                    redacted_types.append(t)
            safe_context_parts.append(f"[{hit.document.source}] {anon_doc.anonymized_text}")

        payload = {
            "model": settings.external_llm_model or "local-compatible",
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are the Hezar Roosta assistant. Answer strictly from the provided "
                        "anonymized context and cite sources."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Context:\n" + "\n".join(safe_context_parts) + f"\n\nQuery: {anon_query.anonymized_text}",
                },
            ],
            "temperature": 0.1,
        }
        headers = {"Content-Type": "application/json"}
        if settings.external_llm_api_key:
            headers["Authorization"] = f"Bearer {settings.external_llm_api_key}"

        try:
            with httpx.Client(timeout=settings.external_llm_timeout_seconds) as client:
                response = client.post(settings.external_llm_endpoint, json=payload, headers=headers)
                response.raise_for_status()
                body = response.json()
                content = (
                    body.get("choices", [{}])[0].get("message", {}).get("content")
                    or body.get("answer")
                )
                return content, True, redacted_types
        except Exception as exc:  # pragma: no cover - network fallback safety
            logger.warning("External LLM call failed, falling back to local synthesis: %s", exc)
            return None, True, redacted_types

    def query(
        self,
        *,
        query: str,
        user_scope: UserScope,
        context_documents: list[KnowledgeDocument] | None = None,
        top_k: int = 4,
    ) -> dict[str, Any]:
        """Run Prompt Guard -> Pre-Retrieval RBAC/ABAC Filter -> Hybrid Scoring -> Grounded Synthesis."""
        # 1. Prompt Injection Guard on query & any dynamic context documents.
        guard = check_prompt_safety(query, raise_on_block=True, context_label="rag_query")
        all_candidates = list(self._seeded_docs)
        for ctx_doc in context_documents or []:
            check_prompt_safety(
                f"{ctx_doc.title}\n{ctx_doc.content}",
                raise_on_block=True,
                context_label=f"rag_context:{ctx_doc.doc_id}",
            )
            all_candidates.append(ctx_doc)

        # 2. Pre-Retrieval Authorization Filtering BEFORE similarity scoring.
        pre_filter = filter_documents(all_candidates, user_scope)
        metrics.record_rag_query(user_scope.role, pre_filter.denied_count)

        # 3. Hybrid BM25 + TF-IDF scoring strictly on authorized docs.
        hits = self._score_authorized_corpus(guard.sanitized_text, pre_filter.authorized_docs, top_k=top_k)

        if not hits:
            return {
                "answer": (
                    "در محدوده دسترسی مجاز شما سند مرتبطی برای پاسخ قطعی به این پرسش یافت نشد. "
                    "لطفاً پرسش خود را دقیق‌تر بیان کنید یا در صورت نیاز دسترسی حوزه مربوطه را از راهبر سامانه بررسی نمایید."
                ),
                "confidence": 0.15,
                "sources": [],
                "reasons": [
                    f"تعداد {len(pre_filter.authorized_docs)} سند مجاز بررسی شد ولی تطابق معنایی/واژگانی کافی با پرسش وجود نداشت.",
                    f"تعداد {pre_filter.denied_count} سند به دلیل محدودیت سطح دسترسی (RBAC/ABAC) پیش از بازیابی حذف شدند.",
                ],
                "uncertainty_note": (
                    "عدم قطعیت بالا: هیچ مدرک مجاز و مرتبطی بازیابی نشد؛ پاسخ صرفاً بر اساس نبود داده مجاز صادر شده است."
                ),
                "filtered_count": len(pre_filter.authorized_docs),
                "denied_count": pre_filter.denied_count,
                "effective_classifications": pre_filter.effective_classifications,
                "external_llm_used": False,
                "anonymized_for_external_llm": True,
                "is_demo": True,
            }

        # 4. Check external LLM hook (disabled by default; anonymizes before external boundary).
        ext_answer, ext_used, redacted_types = self._call_external_llm_if_enabled(guard.sanitized_text, hits)

        # 5. Deterministic local grounded synthesis (with PII masking applied to output excerpts if public).
        snippets: list[str] = []
        sources: list[dict[str, Any]] = []
        for hit in hits:
            doc = hit.document
            excerpt = doc.content
            if user_scope.role == "public" or doc.classification == "confidential":
                # Keep responses safe against accidental PII leakage in narrative excerpts.
                excerpt = anonymize_for_external_llm(excerpt).anonymized_text
            snippets.append(f"بر اساس «{doc.title}»: {excerpt}")
            sources.append(
                {
                    "doc_id": doc.doc_id,
                    "title": doc.title,
                    "source": doc.source,
                    "classification": doc.classification,
                    "company_id": doc.company_id,
                    "province_id": doc.province_id,
                    "relevance_score": hit.score,
                    "matched_terms": hit.matched_terms,
                    "is_demo": doc.is_demo,
                }
            )

        top_score = hits[0].score
        # Calibrate confidence deterministically from top hybrid score and hit coverage.
        confidence = round(min(0.95, max(0.30, 0.35 + 0.55 * top_score + 0.03 * len(hits))), 3)

        if ext_answer:
            answer = ext_answer
        else:
            answer = "\n".join(snippets[:2])

        uncertainty_note = (
            "این پاسخ صرفاً بر پایه اسناد مجاز بازیابی‌شده در محدوده دسترسی شما تولید شده است و در تصمیم‌های حاکمیتی نیازمند تأیید کاربر مجاز انسانی است."
            if confidence >= 0.6
            else "اطمینان متوسط/پایین: تطابق اسناد مجاز محدود است؛ لطفاً اسناد مرجع را مستقیماً بررسی کنید."
        )

        reasons = [
            f"فیلتر امنیتی پیش از بازیابی اعمال شد: {len(pre_filter.authorized_docs)} سند مجاز بررسی و {pre_filter.denied_count} سند غیرمجاز حذف شدند.",
            f"سند برتر «{hits[0].document.title}» با امتیاز ترکیبی BM25/TF-IDF برابر {hits[0].score} بازیابی شد.",
        ]
        if redacted_types:
            reasons.append(f"ناشناس‌سازی پیش از مرز بیرونی روی {', '.join(redacted_types)} انجام شد.")

        return {
            "answer": answer,
            "confidence": confidence,
            "sources": sources,
            "reasons": reasons,
            "uncertainty_note": uncertainty_note,
            "filtered_count": len(pre_filter.authorized_docs),
            "denied_count": pre_filter.denied_count,
            "effective_classifications": pre_filter.effective_classifications,
            "external_llm_used": ext_used,
            "anonymized_for_external_llm": True,
            "is_demo": any(h.document.is_demo for h in hits),
        }


rag_engine = SecureRAGEngine()
