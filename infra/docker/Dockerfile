# syntax=docker/dockerfile:1.7
# One Dockerfile, targets: api, worker, admin, web, backup.
#   docker build -f infra/docker/Dockerfile --target api -t shootspot-api .
# Services run TypeScript through tsx (ADR 0001); bundling is a later optimisation.

FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 CI=1
RUN corepack enable && corepack prepare pnpm@11.22.0 --activate
WORKDIR /repo

# ---- install + build (only the server-side workspace packages) ----------------------------------
FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY services/api/package.json services/api/
COPY services/worker/package.json services/worker/
COPY apps/admin/package.json apps/admin/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
# Patient downloads: on a slow line, pnpm's 1-minute limit fails on the large packages.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --fetch-timeout=900000 --network-concurrency=6 \
      --filter "@shootspot/api..." --filter "@shootspot/worker..." --filter "@shootspot/admin..." \
      --filter "@shootspot/web..."
COPY packages/shared packages/shared
COPY services services
COPY apps/admin apps/admin
COPY apps/web apps/web
# Next.js bakes rewrite destinations in at build time: the admin proxies to the `api` container.
ARG ADMIN_API_URL=http://api:4000
RUN API_URL=$ADMIN_API_URL pnpm --filter @shootspot/admin build
# The member web reads API_URL at runtime (its proxy is a route handler), set in compose.
RUN pnpm --filter @shootspot/web build
# Self-contained production folders: each service gets only its own runtime dependencies.
RUN pnpm --filter @shootspot/api --prod deploy --legacy /out/api \
 && pnpm --filter @shootspot/worker --prod deploy --legacy /out/worker
# better-auth declares Next.js/React as *optional* peers (for its Next integration, unused here);
# pnpm links the admin's copy because it exists in the workspace. Drop ~330 MB from the API image.
RUN rm -rf /out/api/node_modules/.pnpm/next@* /out/api/node_modules/.pnpm/@next+* \
           /out/api/node_modules/.pnpm/react-dom@* /out/api/node_modules/.pnpm/react@* \
 && node -e "require('node:fs').readdirSync('/out/api/node_modules/.pnpm').forEach(d=>{if(/^(next|@next)/.test(d))process.exit(1)})"

# ---- api ----------------------------------------------------------------------------------------
FROM node:24-bookworm-slim AS api
ENV NODE_ENV=production PORT=4000 HOST=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /out/api ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--import", "tsx", "src/main.ts"]

# ---- worker -------------------------------------------------------------------------------------
FROM node:24-bookworm-slim AS worker
# The ONNX runtime (face blur, D-45) has telemetry built in: off.
ENV NODE_ENV=production ORT_DISABLE_TELEMETRY=1
WORKDIR /app
COPY --from=build --chown=node:node /out/worker ./
USER node
CMD ["node", "--import", "tsx", "src/main.ts"]

# ---- backup (pg_dump 18 + restic) ----------------------------------------------------------------
FROM postgres:18-alpine AS backup
RUN apk add --no-cache restic tzdata
COPY infra/docker/backup.sh /usr/local/bin/backup.sh
RUN chmod 755 /usr/local/bin/backup.sh
ENTRYPOINT ["/usr/local/bin/backup.sh"]

# ---- admin (Next.js standalone) -----------------------------------------------------------------
FROM node:24-bookworm-slim AS admin
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/admin/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/admin/.next/static ./apps/admin/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/admin/server.js"]

# ---- web: member gallery (D-44, Next.js standalone) ----------------------------------------------
FROM node:24-bookworm-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
