// bun run preview: the built server with a database of its own. The browser tests run against it, and they create
// accounts and bookings, so a DATABASE_URL in your shell is ignored. What it mails is at the port ten higher: http://localhost:4417/<address>.
import { join } from "node:path";
import { database } from "./database.ts";
import { listener } from "./listener.ts";
import { mailbox } from "./mailbox.ts";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { port: number; preview?: Record<string, string> };
};
const port = process.env.PORT ?? String(config.port);
const mail = mailbox(Number(port) + 10);
const secret = crypto.randomUUID() + crypto.randomUUID();
const data = await database(root, secret);
const server = Bun.spawn([process.execPath, ".output/server/index.mjs"], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: port,
    SITE_URL: `http://localhost:${port}`,
    DATABASE_URL: data.url,
    MAIL_KEY: "test",
    GOOGLE_ID: "test",
    GOOGLE_SECRET: "test",
    MAIL_FROM: "Tests <tests@example.com>",
    MAIL_URL: mail.url.href,
    VOICE_URL: listener().url.origin,
    INSIDE_HOSTS: `127.0.0.1:${port}`,
    VOICE_NAME: "test",
    SCRIPT: "on",
    BETTER_AUTH_SECRET: secret,
    ...config.preview,
  },
});
let isAsked = false;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    isAsked = true;
    server.kill();
  });
const code = await server.exited;
data.done();
process.exit(isAsked ? 0 : code);
