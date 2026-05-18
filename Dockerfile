FROM oven/bun:1.2.20 AS deps
WORKDIR /app
# better-sqlite3 requires native compilation
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.2.20 AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

RUN bun run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Match libc with the deps stage (oven/bun:1.2.20 is debian-based) so the
# native better-sqlite3 binary built in deps is loadable here. We still
# need to rebuild it against Node's V8 ABI below since bun's V8 ABI
# differs from Node 20's.
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

RUN mkdir -p .next /data
RUN chown nextjs:nodejs .next /data

# Full node_modules (not standalone) so indexer.mjs can resolve viem + better-sqlite3
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/docker/migrations ./docker/migrations

# Rebuild better-sqlite3 against Node's V8 ABI (bun's V8 has a different
# NODE_MODULE_VERSION so the binary from deps won't load under `node`).
RUN cd node_modules/better-sqlite3 && npm rebuild better-sqlite3 \
    && cd /app

RUN chown -R nextjs:nodejs node_modules && chmod +x scripts/start.sh

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["sh", "scripts/start.sh"]
