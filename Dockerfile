FROM node:20-bookworm-slim AS deps

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./

# Build native modules (sqlite3) from source so the resulting binary matches
# this image's glibc. The default prebuilt binary is built on a newer Linux
# (GLIBC 2.38+) and fails to load on Debian bookworm (GLIBC 2.36).
RUN npm_config_build_from_source=true npm ci --omit=dev \
    && npm cache clean --force

FROM node:20-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/school.db \
    TRUST_PROXY=1

WORKDIR /app

RUN mkdir -p /data && chown node:node /data

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node server/ ./server/
COPY --chown=node:node public/ ./public/
COPY --chown=node:node scripts/db-sync.js ./scripts/db-sync.js

RUN rm -rf server/legacy

USER node

VOLUME ["/data"]
EXPOSE 3000

CMD ["node", "server/server.js"]

