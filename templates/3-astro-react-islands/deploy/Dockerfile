# Builds the site and serves it with Caddy. No Bun, no source and no root user in the final image.
FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
# .env never comes into an image. What the build has to know arrives here, from compose.yml. Add your own to both.
ARG SITE_URL VITE_API_URL
RUN bun run build

FROM caddy:2.11-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
