# What a sandbox has in it: Bun, Node with npm and pnpm, Python, git. Add what your work needs.
FROM oven/bun:1.5.0-alpine AS bun
FROM node:24-alpine AS box
RUN apk add --no-cache bash coreutils curl git python3 && npm install -g pnpm@10 && npm cache clean --force
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
# Docker copies these into the empty folder of a new sandbox before it starts, so they are there for its first command.
RUN mkdir -p /box/work /box/home

# Starts and stops them. It holds the socket of Docker, which is as much as root on this machine, so it is a program of
# its own: the app only has its address and a key.
FROM oven/bun:1.5.0-alpine AS runner
WORKDIR /app
COPY runner.ts .
EXPOSE 8080
CMD ["bun", "runner.ts"]
