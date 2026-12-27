FROM node:24-alpine AS base
RUN npm install -g pnpm@12.21.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/game-sdk/package.json packages/game-sdk/
COPY packages/shared/package.json packages/shared/
COPY games/package.json games/

# Oberfläche bauen
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Nur die Pakete, die der Server zur Laufzeit braucht
FROM base AS runtime-deps
RUN pnpm install --frozen-lockfile --prod --filter "@spiele/server..."

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-deps /app ./
COPY apps/server/src apps/server/src
COPY packages packages
COPY games games
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/server/src/index.ts"]
