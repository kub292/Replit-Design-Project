# syntax=docker/dockerfile:1

FROM --platform=linux/amd64 node:24-bookworm-slim AS builder

WORKDIR /app

# Enable pnpm via Corepack
RUN corepack enable && corepack prepare pnpm@10.28.2 --activate

# Copy workspace manifests first for layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json tsconfig.json ./
COPY artifacts/api-server/package.json artifacts/api-server/package.json
COPY artifacts/camera-health-dashboard/package.json artifacts/camera-health-dashboard/package.json
COPY lib/api-client-react/package.json lib/api-client-react/package.json
COPY lib/api-spec/package.json lib/api-spec/package.json
COPY lib/api-zod/package.json lib/api-zod/package.json
COPY lib/db/package.json lib/db/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy source code needed for the dashboard and API server
COPY lib ./lib
COPY artifacts/api-server ./artifacts/api-server
COPY artifacts/camera-health-dashboard ./artifacts/camera-health-dashboard

# Build shared TypeScript libraries, frontend bundle, and API server bundle
RUN pnpm run typecheck:libs \
  && PORT=8080 BASE_PATH=/camera-health-dashboard/ pnpm --filter @workspace/camera-health-dashboard run build \
  && pnpm --filter @workspace/api-server run build

FROM --platform=linux/amd64 node:24-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV BASE_PATH=/camera-health-dashboard/
ENV STATIC_DIR=/app/public

COPY --from=builder /app/artifacts/api-server/dist ./dist
COPY --from=builder /app/artifacts/camera-health-dashboard/dist/public ./public

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/api/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--enable-source-maps", "/app/dist/index.mjs"]
