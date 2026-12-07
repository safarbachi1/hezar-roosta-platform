# ==============================================================================
# Stage 1: Dependencies
# ==============================================================================
FROM node:22-alpine AS deps

WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

# ==============================================================================
# Stage 2: Next.js Standalone Build
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ .

# Strip any local env files before production build
RUN rm -f .env .env.local .env.*.local \
    && npm run build

# ==============================================================================
# Stage 3: Minimal Non-Root Runtime (Next.js Standalone)
# ==============================================================================
FROM node:22-alpine AS runtime

LABEL org.opencontainers.image.title="hezar-roosta-frontend" \
      org.opencontainers.image.description="Hezar Roosta Next.js RTL Frontend & Public Portal"

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME="0.0.0.0" \
    PORT=3000

RUN addgroup -g 10003 -S nextjs \
    && adduser -u 10003 -S -G nextjs -h /app -s /sbin/nologin nextjs

WORKDIR /app

COPY --from=builder --chown=nextjs:nextjs /app/public ./public
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static ./.next/static

EXPOSE 3000

USER nextjs

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
