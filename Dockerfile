FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@11.25.0

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/app/data ONLINE_DATA_DIR=/app/online-data REQUIRE_EXISTING_DATA=1
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/online ./online
COPY --chown=node:node scripts/backup.mjs scripts/backup-unified.mjs scripts/check-unified-data.mjs scripts/entrypoint.mjs ./scripts/
RUN mkdir -p /app/data/uploads /app/online-data && chown -R node:node /app/data /app/online-data
RUN node -e "import('google-auth-library').then(m=>{if(!m.JWT)process.exit(1)})"
COPY --chown=node:node src/lib/cafe-day.ts src/lib/daily-close.ts src/lib/closing-key.ts src/lib/closing-money.ts src/lib/debts.ts src/lib/debt-rows.ts src/lib/finance-flow.ts ./src/lib/
RUN node -e "import('./src/lib/debts.ts').then(()=>import('./online/reports/model.mjs'))"
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "scripts/entrypoint.mjs"]
