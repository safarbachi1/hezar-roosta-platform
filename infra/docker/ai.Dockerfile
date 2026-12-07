# ==============================================================================
# Stage 1: Python Virtualenv Builder
# ==============================================================================
FROM python:3.13-slim AS builder

WORKDIR /build

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY ai-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# ==============================================================================
# Stage 2: Hardened Non-Root AI FastAPI Runtime
# ==============================================================================
FROM python:3.13-slim AS runtime

LABEL org.opencontainers.image.title="hezar-roosta-ai-service" \
      org.opencontainers.image.description="Hezar Roosta Secure RAG & GeoAI FastAPI Service"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

# Create non-root user (UID/GID 10002)
RUN groupadd -g 10002 aiuser \
    && useradd -u 10002 -g aiuser -m -d /app -s /usr/sbin/nologin aiuser

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY --chown=aiuser:aiuser ai-service/ /app/

# Remove dev/test/secret artifacts if present
RUN rm -rf /app/.env /app/.env.* /app/.git /app/tests /app/.pytest_cache

EXPOSE 8001

USER aiuser

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=3)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "2", "--no-access-log"]
