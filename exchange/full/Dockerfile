FROM node:22-bookworm AS build
WORKDIR /app
RUN npm install --global pnpm@10.13.1
# Archive of the complete upstream monorepo, including local workspace packages.
ADD https://codeload.github.com/orbs-network/pancake-frontend/tar.gz/380e0d9a8421d2bf139c2997415bf91dba0318c2 /tmp/pancake.tgz
RUN echo "eeb84c1e8ddc70d174e88714f21564d31d0cb3b06bef353c23daa294a513c612  /tmp/pancake.tgz" | sha256sum -c - \
 && tar xzf /tmp/pancake.tgz --strip-components=1 \
 && rm /tmp/pancake.tgz
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 HUSKY=0 NODE_OPTIONS=--max-old-space-size=8192
RUN pnpm install --frozen-lockfile --filter pancake-frontend --filter 'web...'
ARG NEXT_PUBLIC_PRIVY_APP_ID
ARG NEXT_PUBLIC_PRIVY_CLIENT_ID
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_APP_ID
# Use only the public wallet client settings supplied for upstream local development.
RUN grep -E '^NEXT_PUBLIC_(PRIVY_(APP|CLIENT)_ID|FIREBASE_(API_KEY|APP_ID)|DEFAULT_PROJECT_ID)=' apps/web/.env.development > apps/web/.env.production.local
RUN sed -i '/^const config = {$/a\  output: "standalone",' apps/web/next.config.mjs \
 && sed -i '/^  experimental: {$/a\    cpus: 2,' apps/web/next.config.mjs \
 && pnpm exec turbo run build --filter=web... --concurrency=2 --env-mode=loose

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=build /app/LICENSE /app/LICENSE
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
