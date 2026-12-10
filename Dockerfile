# syntax=docker/dockerfile:1
# One image, two processes: the app (API + web) and the MCP server. ADR-0007.

# --- Build: install the workspace, build web, bundle api and mcp ---
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @hybridx/web build \
 && pnpm --filter @hybridx/api build \
 && pnpm --filter @hybridx/mcp build

# --- Runtime: bundles + the one native module, as a non-root user ---
FROM node:24-alpine AS runtime
WORKDIR /app
# argon2 is native (prebuilt for musl on amd64 and arm64); everything else is bundled.
RUN npm install --omit=dev --no-save --no-audit --no-fund @node-rs/argon2@2.2.2 \
 && npm cache clean --force
COPY --from=build /repo/apps/api/dist ./api
COPY --from=build /repo/apps/mcp/dist ./mcp
COPY --from=build /repo/apps/web/dist ./web
COPY docs/architecture/recommender.md ./methodology.md

ARG APP_VERSION=dev
ENV NODE_ENV=production \
    APP_VERSION=${APP_VERSION} \
    WEB_DIST=/app/web \
    MIGRATIONS_DIR=/app/api/migrations \
    METHODOLOGY_PATH=/app/methodology.md

USER node
EXPOSE 3090 8770
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3090/api/health >/dev/null || exit 1

# Settings come from the environment, or from /app/.env in the homelab image.
CMD ["node", "--enable-source-maps", "--env-file-if-exists=/app/.env", "api/main.js"]

# --- Homelab settings: deploy/homelab/.env minus the build-only REGISTRY key ---
# It reaches this build only through the `homelab-env` build context (build-and-push.sh);
# the main context excludes it (.dockerignore). Never push the homelab image to a public registry.
FROM alpine:3.25 AS homelab-settings
COPY --from=homelab-env .env /in/.env
RUN mkdir /out \
 && grep -E '^[A-Za-z_][A-Za-z0-9_]*=' /in/.env | grep -v '^REGISTRY=' > /out/.env

FROM runtime AS homelab
COPY --from=homelab-settings --chown=node:node --chmod=600 /out/.env /app/.env

# Default target stays the plain runtime image (no credentials).
FROM runtime
