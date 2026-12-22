# Jackdaw — the zero-secret owner-UI image (extracted from the mantle
# monorepo's `client` target at the repo split, 2026-08-13).
#
# No DB, no SESSION_SECRET — runtime config is compose env
# (MANTLE_SERVER_ORIGIN) read per-request by /env.js, so ONE image serves any
# brain. The image name stays `mantle-client` for fleet compatibility; the
# compose file that runs it ships with the mantle deploy bundle.
#
# The UI is static files now (docs/static-ui-host.md). The final image holds
# the export and one bundled host server (client/host), and runs it on Bun:
# no Next server, no node_modules.
# Composes already on boxes healthcheck with `node -e "fetch(...)"`; the
# official Bun image ships `node` as a link to bun, and that check passes
# (tested 2026-11-01), so no compose change is needed. The build stages stay
# on Node, for next build; Bun installs the packages there.

# Bun pinned to .bun-version, and by its index digest too (read 2026-12-22; the
# image was built 2026-12-18, and its linux/amd64 bun is byte-identical to the
# release zip that install-bun.sh checks), so a re-pushed tag cannot change what
# boxes run. Move both together. The build stages keep node:26-slim on its tag:
# they ship nothing, and the tag brings Node's security releases.
FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d AS bun

FROM node:26-slim AS deps
WORKDIR /app

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
# Manifests first so the install layer caches when only source changes. Keep
# in sync with the workspace (client/* + packages/* + e2e).
COPY bun.lock bunfig.toml package.json ./
COPY patches patches
COPY stubs stubs
COPY client/web/package.json client/web/package.json
COPY client/host/package.json client/host/package.json
COPY packages/web-ui/package.json packages/web-ui/package.json
COPY e2e/package.json e2e/package.json

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 build-essential ca-certificates \
    && bun install --frozen-lockfile \
    && apt-get purge -y python3 build-essential && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/* /root/.bun/install/cache /root/.cache

COPY . .

FROM deps AS build
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ARG MANTLE_GIT_SHA=""
ARG MANTLE_BUILD_TIME=""
ENV MANTLE_GIT_SHA=$MANTLE_GIT_SHA
ENV MANTLE_BUILD_TIME=$MANTLE_BUILD_TIME
RUN bun run --cwd client/web build && bun run --cwd client/host build

# The image boxes run. Keeps the box's contract: port 3000, /env.js answering
# 200 (the compose healthcheck), the same environment.
FROM bun AS client
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/client/web/out ./out
COPY --from=build /app/client/host/dist/server.mjs ./server.mjs
USER bun
EXPOSE 3000
CMD ["bun", "server.mjs"]
