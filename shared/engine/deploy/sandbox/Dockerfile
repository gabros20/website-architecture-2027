# What a sandbox has in it: Bun, Node with npm and pnpm, Python, git. Add what your work needs.
FROM oven/bun:1.5.0-alpine AS bun
FROM node:24-alpine AS box
RUN apk add --no-cache bash coreutils curl git python3 && npm install -g pnpm@10 && npm cache clean --force
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
# Docker copies these into the empty folder of a new sandbox before it starts, so they are there for its first command.
RUN mkdir -p /box/work /box/home
# Where commands start on Vercel.
WORKDIR /box/work

# The same with a browser, for agents that build pages: 1.2 GB instead of 0.4. Set SANDBOX_KIND=web in deploy/.env.
# Chromium comes from Alpine, because nobody else builds one for it. Chinese, Japanese and Korean need font-noto-cjk.
FROM box AS web
RUN apk add --no-cache chromium font-liberation font-noto font-noto-emoji && npm install -g agent-browser@0.45.1 && npm cache clean --force
# Chromium's own sandbox wants rights that nothing has in here. The one around all of this does its work.
ENV AGENT_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium AGENT_BROWSER_ARGS=--no-sandbox,--disable-dev-shm-usage
# Where Playwright looks for Chrome, so tests of a project with `channel: "chrome"` run without a download.
RUN mkdir -p /opt/google/chrome && ln -s /usr/bin/chromium /opt/google/chrome/chrome

# The same with a screen, for agents that use programs like a person does. Set SANDBOX_KIND=desk in deploy/.env. Add the
# programs that your agents need. Those built with GTK or Qt say what they show, and so does the browser.
FROM web AS desk
RUN apk add --no-cache xvfb xsetroot openbox dbus at-spi2-core glib libxtst libxdamage libturbojpeg mousepad pcmanfm lxterminal adwaita-icon-theme
COPY desk.ts /usr/local/lib/desk.ts

# Starts and stops them. It holds the socket of Docker, which is as much as root on this machine, so it is a program of
# its own: the app only has its address and a key.
FROM oven/bun:1.5.0-alpine AS runner
WORKDIR /app
COPY runner.ts .
EXPOSE 8080
CMD ["bun", "runner.ts"]
