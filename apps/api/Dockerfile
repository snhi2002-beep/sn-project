FROM node:24.22.1-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.4.2 --activate
WORKDIR /app

FROM base AS builder

COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter api build

FROM base AS runner

ENV NODE_ENV=production
WORKDIR /app

RUN groupadd --system --gid 1001 api \
  && useradd --system --uid 1001 --gid api api

COPY --from=builder --chown=api:api /app /app

USER api
EXPOSE 3001

CMD ["pnpm", "--filter", "api", "start"]
