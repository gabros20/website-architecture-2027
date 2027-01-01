# Builds the server and runs it without the source, the build tools or a root user.
FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1.5.0-alpine
WORKDIR /app
COPY --from=build /app/.output .output
COPY --from=build /app/deploy/healthy.mjs .
USER bun
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --start-period=10s CMD ["bun", "healthy.mjs", "http://127.0.0.1:3000/api/health"]
CMD ["bun", ".output/server/index.mjs"]
