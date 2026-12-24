// bun run preview: the built server with an empty database in memory. The browser tests run against it, and they create
// accounts and bookings, so a DATABASE_URL in your shell is ignored. What it mails is at the port ten higher: http://localhost:4417/<address>.
import { join } from "node:path";
import { listener } from "./listener.ts";
import { mailbox } from "./mailbox.ts";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { port: number };
};
const port = process.env.PORT ?? String(config.port);
const mail = mailbox(Number(port) + 10);
const server = Bun.spawn([process.execPath, ".output/server/index.mjs"], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: port,
    SITE_URL: `http://localhost:${port}`,
    DATABASE_URL: "pglite:memory",
    MAIL_KEY: "test",
    GOOGLE_ID: "test",
    GOOGLE_SECRET: "test",
    MAIL_FROM: "Tests <tests@example.com>",
    MAIL_URL: mail.url.href,
    VOICE_URL: listener().url.origin,
    INSIDE_HOSTS: `127.0.0.1:${port}`,
    VOICE_NAME: "test",
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
  },
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill());
process.exit(await server.exited);
