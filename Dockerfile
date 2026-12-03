# syntax=docker/dockerfile:1
# Production images for the API and the web app, built from the whole workspace.
# Build: docker compose -f compose.prod.yaml build (see docs/deploiement.md)

FROM node:24.21.0-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    TURBO_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    npm_config_verify_deps_before_run=false \
    PATH=/pnpm:$PATH
# Optional extra CA for builds behind a TLS-inspecting proxy:
#   docker build --secret id=extra_ca,src=/path/to/ca.pem ...
RUN --mount=type=secret,id=extra_ca,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/extra_ca ] && echo /run/secrets/extra_ca) \
    npm install --global pnpm@12.10.1
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/content/package.json packages/content/
COPY packages/db/package.json packages/db/
COPY packages/evals/package.json packages/evals/
COPY packages/examiner/package.json packages/examiner/
COPY packages/llm/package.json packages/llm/
COPY packages/shared/package.json packages/shared/
# Scripts are skipped: no .env file or git hooks belong in an image.
RUN --mount=type=secret,id=extra_ca,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/extra_ca ] && echo /run/secrets/extra_ca) \
    pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
RUN --mount=type=secret,id=extra_ca,required=false \
    export NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/extra_ca ] && echo /run/secrets/extra_ca); \
    rm -f .env && pnpm --filter @kompri/db generate
# next.config validates API_URL at build time; the runtime value comes from compose.
# NEXT_OUTPUT=standalone traces the files the server needs into .next/standalone.
ARG API_URL=http://api:3001
RUN API_URL=$API_URL NEXT_OUTPUT=standalone pnpm --filter @kompri/web build

# Full workspace with the Prisma CLI and content sources: migrations and seed only.
FROM build AS tools
ENV NODE_ENV=production
USER node
WORKDIR /app/packages/db

# Production dependencies of the API and its workspace packages, nothing else.
FROM base AS api-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/content/package.json packages/content/
COPY packages/db/package.json packages/db/
COPY packages/evals/package.json packages/evals/
COPY packages/examiner/package.json packages/examiner/
COPY packages/llm/package.json packages/llm/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=secret,id=extra_ca,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/extra_ca ] && echo /run/secrets/extra_ca) \
    pnpm install --frozen-lockfile --prod --ignore-scripts --filter "@kompri/api..."

# API runtime: no package manager, no dev tools, files owned by root and read-only
# for the process. tsx runs the TypeScript sources (NestJS decorators need it).
FROM node:24.21.0-alpine AS api
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3001
WORKDIR /app
COPY --from=api-deps /app/package.json ./
COPY --from=api-deps /app/node_modules ./node_modules
COPY --from=api-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY apps/api/package.json apps/api/tsconfig.json ./apps/api/
COPY apps/api/src ./apps/api/src
COPY packages/config/tsconfig.base.json ./packages/config/
COPY --from=api-deps /app/packages ./packages
COPY packages/content/src ./packages/content/src
COPY packages/content/data ./packages/content/data
COPY packages/db/src ./packages/db/src
COPY --from=build /app/packages/db/src/generated ./packages/db/src/generated
COPY packages/examiner/src ./packages/examiner/src
COPY packages/llm/src ./packages/llm/src
COPY packages/shared/src ./packages/shared/src
RUN find apps/api/src packages -name "*.test.ts" -delete \
    && rm -rf packages/evals
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:3001/health || exit 1
WORKDIR /app/apps/api
CMD ["node", "--import", "tsx", "src/main.ts"]

# Web runtime: the traced standalone server and its static files only.
FROM node:24.21.0-alpine AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
# The only path the server may write to (rendering cache), mounted as tmpfs in compose.
RUN mkdir -p apps/web/.next/cache && chown node:node apps/web/.next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1
CMD ["node", "apps/web/server.js"]
