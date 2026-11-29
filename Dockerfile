FROM node:20-bookworm-slim AS deps

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev && npm cache clean --force

FROM node:20-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/server/school.db \
    TRUST_PROXY=1

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY server/ ./server/
COPY public/ ./public/
COPY scripts/db-sync.js ./scripts/db-sync.js

RUN rm -rf server/legacy

EXPOSE 3000

CMD ["sh", "-c", "while [ ! -f /app/.ready ]; do sleep 0.2; done; exec node server/server.js"]

