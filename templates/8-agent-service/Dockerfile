# Builds the server and runs it without the source, the build tools or a root user. The agents go into the image: whoever
# can change a mounted folder with tools can run code in here.
FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1.5.0-alpine
WORKDIR /app
COPY --from=build /app/.output .output
COPY --from=build /app/agents agents
# The only folder it may write to: the notebook of the example. Your own agents may not need one.
RUN mkdir .data && chown bun .data
USER bun
ENV NODE_ENV=production PORT=4409
EXPOSE 4409
HEALTHCHECK --interval=30s --start-period=10s --start-interval=1s CMD ["bun", "-e", "process.exit((await fetch('http://localhost:4409/health')).ok ? 0 : 1)"]
CMD ["bun", ".output/main.js"]
