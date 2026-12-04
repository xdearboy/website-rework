ARG REGISTRY=mirror.gcr.io
FROM ${REGISTRY}/oven/bun:1.3.5-alpine AS frontend-builder
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY . .

# after the install layer: GIT_COMMIT_HASH changes every commit and would
# otherwise invalidate the dependency cache on every build
ARG VITE_GALLERY_BASE_URL
ARG GIT_COMMIT_HASH=dev
ENV VITE_GALLERY_BASE_URL=${VITE_GALLERY_BASE_URL}
ENV GIT_COMMIT_HASH=${GIT_COMMIT_HASH}

RUN bun run build

FROM ${REGISTRY}/library/nginx:1.27-alpine AS web
COPY --from=frontend-builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
RUN chown -R 101:101 /usr/share/nginx/html /var/cache/nginx /var/log/nginx
USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

FROM ${REGISTRY}/oven/bun:1.3.5-alpine AS api
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

COPY tsconfig.json ./
COPY src/server ./src/server
COPY src/features/wishlist/data.ts ./src/features/wishlist/data.ts
COPY src/features/wishlist/types.ts ./src/features/wishlist/types.ts
COPY src/features/music/types.ts ./src/features/music/types.ts
COPY src/features/home/lib/lastfm-client.ts ./src/features/home/lib/lastfm-client.ts
COPY src/shared/lib/winterCountdown.ts ./src/shared/lib/winterCountdown.ts
RUN chown -R bun:bun /app

USER bun
EXPOSE 3000
CMD ["bun", "src/server/index.ts"]
