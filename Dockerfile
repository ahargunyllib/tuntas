# syntax=docker/dockerfile:1
# One build for every app, then one small image per app (ADR-002, ADR-013):
#   docker build --target server .   (also discord-bot, telegram-bot, mock-api, web)
# Follows https://viteplus.dev/guide/docker.

ARG VP_IMAGE=ghcr.io/voidzero-dev/vite-plus:1.9.0

# --- Build every app once ---
FROM ${VP_IMAGE} AS build
WORKDIR /app
# Manifests first, so the install layer is cached until dependencies change.
COPY --chown=vp:vp package.json pnpm-lock.yaml pnpm-workspace.yaml .node-version ./
COPY --chown=vp:vp --parents apps/*/package.json packages/*/package.json ./
RUN vp install --frozen-lockfile
COPY --chown=vp:vp . .
RUN vp run build
# The exact Node.js from .node-version, for the runtime images.
RUN cp "$(vp env which node | head -1)" /tmp/node

# --- Production dependencies, one install per app ---
# Workspace packages are bundled into dist/, so only third-party packages are needed.
FROM ${VP_IMAGE} AS deps-base
WORKDIR /app
COPY --chown=vp:vp package.json pnpm-lock.yaml pnpm-workspace.yaml .node-version ./
COPY --chown=vp:vp --parents apps/*/package.json packages/*/package.json ./

FROM deps-base AS deps-server
RUN vp install --frozen-lockfile --prod --ignore-scripts --filter server

FROM deps-base AS deps-discord-bot
RUN vp install --frozen-lockfile --prod --ignore-scripts --filter discord-bot

FROM deps-base AS deps-telegram-bot
RUN vp install --frozen-lockfile --prod --ignore-scripts --filter telegram-bot

FROM deps-base AS deps-mock-api
RUN vp install --frozen-lockfile --prod --ignore-scripts --filter mock-api

# --- Node.js runtime: no vp, no package manager ---
FROM debian:trixie-slim AS node
COPY --from=build /tmp/node /usr/local/bin/node
ENV NODE_ENV=production
WORKDIR /app
USER nobody

FROM node AS server
COPY --from=deps-server /app/node_modules ./node_modules
COPY --from=deps-server /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=build /app/apps/server/dist ./apps/server/dist
# @tuntas/db is bundled into dist/main.mjs and reads migrations from ../migrations.
COPY --from=build /app/packages/db/migrations ./apps/server/migrations
WORKDIR /app/apps/server
EXPOSE 3000
# OpenTelemetry loads before the app, so it can patch http, pg, and undici (ADR-017).
CMD ["node", "--enable-source-maps", "--import", "./dist/instrumentation.mjs", "dist/main.mjs"]

FROM node AS discord-bot
COPY --from=deps-discord-bot /app/node_modules ./node_modules
COPY --from=deps-discord-bot /app/apps/discord-bot/node_modules ./apps/discord-bot/node_modules
COPY --from=build /app/apps/discord-bot/dist ./apps/discord-bot/dist
WORKDIR /app/apps/discord-bot
CMD ["node", "--enable-source-maps", "dist/main.mjs"]

FROM node AS telegram-bot
COPY --from=deps-telegram-bot /app/node_modules ./node_modules
COPY --from=deps-telegram-bot /app/apps/telegram-bot/node_modules ./apps/telegram-bot/node_modules
COPY --from=build /app/apps/telegram-bot/dist ./apps/telegram-bot/dist
WORKDIR /app/apps/telegram-bot
CMD ["node", "--enable-source-maps", "dist/main.mjs"]

FROM node AS mock-api
COPY --from=deps-mock-api /app/node_modules ./node_modules
COPY --from=deps-mock-api /app/apps/mock-api/node_modules ./apps/mock-api/node_modules
COPY --from=build /app/apps/mock-api/dist ./apps/mock-api/dist
WORKDIR /app/apps/mock-api
EXPOSE 4010
CMD ["node", "--enable-source-maps", "dist/main.mjs"]

# --- Caddy: serves the console and proxies /rpc to the server ---
FROM caddy:2.11-alpine AS web
COPY docker/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/console/dist /srv
