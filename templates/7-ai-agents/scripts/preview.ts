// bun run preview: the built server with a database of its own. The browser tests run against it, and they create
// accounts and bookings, so a DATABASE_URL in your shell is ignored. What it mails is at the port ten higher: http://localhost:4418/<address>.
import { join } from "node:path";
import { app } from "./app.ts";
import { boxes, BOX_KEY } from "./boxes.ts";
import { database } from "./database.ts";
import { github } from "./github.ts";
import { listener } from "./listener.ts";
import { mailbox } from "./mailbox.ts";
import { APP_HOST } from "./names.ts";
import { service } from "./service.ts";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as {
  config: { port: number; preview?: Record<string, string> };
};
const port = process.env.PORT ?? String(config.port);
const mail = mailbox(Number(port) + 10);
const secret = crypto.randomUUID() + crypto.randomUUID();
const data = await database(root, secret);
// A service with tools to connect, twenty higher: http://localhost:4428/mcp.
service(Number(port) + 20);
// What the assistant runs in its sandbox happens in a temporary folder here.
const sandbox = boxes();
// A GitHub with one project, thirty higher.
const hub = github(
  { "README.md": "# Ink\n", "check.sh": "test -s README.md\n" },
  { port: Number(port) + 30, back: `http://localhost:${port}/api/github` },
);
// An app that wants to use the assistant, forty higher.
const ink = app(Number(port) + 40);
const server = Bun.spawn([process.execPath, "--preload", "./scripts/names.ts", ".output/server/index.mjs"], {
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
    INSIDE_HOSTS: `localhost,127.0.0.1:${port},${APP_HOST}`,
    APPS: "on",
    ...ink.settings,
    SANDBOX: sandbox.url,
    SANDBOX_KEY: BOX_KEY,
    ...hub.settings,
    VOICE_URL: listener().url.origin,
    SPEECH_URL: listener().url.origin,
    SPEECH_NAME: "hum",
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
await Promise.all([sandbox.stop(), hub.stop(), ink.stop()]);
process.exit(isAsked ? 0 : code);
