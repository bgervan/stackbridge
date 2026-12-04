# One-command run: docker compose up --build  (app on http://localhost:3000)
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
# Scripts run later, once the sources are in (postinstall needs them for `nuxt prepare`).
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    NUXT_DB_URL=file:/app/.data/stackbridge.db
COPY --from=build /app/.output ./.output
# Migrations are applied at start-up from this path (see server/plugins/database.ts).
COPY --from=build /app/server/db/migrations ./server/db/migrations
# The volume starts as a copy of this folder, so it must exist and belong to the runtime user.
RUN mkdir -p /app/.data && chown node:node /app/.data
VOLUME /app/.data
EXPOSE 3000
USER node
CMD ["node", ".output/server/index.mjs"]
