# Build: Vite+ produces the static game in dist/, the design board in dist/design/ (served under /design/) and the
# admin dashboard in dist/admin/ (served under /admin/, behind HTTP Basic).
FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor ./vendor
RUN pnpm install --frozen-lockfile
COPY . .
# The release the image is for (scripts/release.ts): build variables the deploy workflow sets on the Coolify app,
# which passes them as build arguments. Unset, the build is a development one (version "dev").
ARG GAME_VERSION="" GAME_RELEASE_DATE="" GAME_RELEASE_TITLE=""
RUN pnpm build && pnpm run design && pnpm run admin && cp -rL node_modules/@adrien-chinour/vigie /vigie

# Run: Node serves the game and the save API (server/, TypeScript run as is). Its one dependency is the Vigie SDK.
# Alpine brings wget, which the Coolify health check needs.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/starfall.db BACKUP_DIR=/data/backups STATIC_DIR=/app/dist MAPS_DIR=/app/dist-maps
COPY server ./server
COPY src/save/protocol.ts ./src/save/protocol.ts
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-maps ./dist-maps
COPY --from=build /vigie ./node_modules/@adrien-chinour/vigie
RUN mkdir -p /data && chown node:node /data && rm -f server/*.test.ts server/tsconfig.json
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD ["wget", "-qO", "/dev/null", "http://127.0.0.1:3000/api/health"]
CMD ["node", "server/main.ts"]
