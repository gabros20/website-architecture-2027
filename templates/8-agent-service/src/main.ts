import { handle } from "./app.ts";
import { openTelegram, PATH } from "./features/channels/telegram.server.ts";
import { readAgents } from "./features/agents/read.server.ts";
import { setFirstKey } from "./features/callers/store.server.ts";
import { worker } from "./features/runs/start.server.ts";
import { forgetTasks, freeAll } from "./features/tasks/store.server.ts";
import { chatFile, closeDoor, forgetVisitors, openFor } from "./features/visitors/visitors.server.ts";
import { getDb } from "./server/db.server.ts";
import { env } from "./server/env.server.ts";
import { models } from "./server/models.server.ts";

const settings = env();
const { AGENTS, API_KEY, DATABASE_URL, DOLLARS_A_DAY, KEEP_DAYS, PORT } = settings;
const { SITE_AGENT, SITE_DOLLARS, SITE_URL, SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET, TELEGRAM_BOT_TOKEN } = settings;
const [agents, db] = await Promise.all([
  readAgents(
    AGENTS,
    models().map((model) => model.id),
  ),
  getDb(),
]);
await setFirstKey(db, API_KEY, DOLLARS_A_DAY).catch((error: unknown) => {
  // Postgres: there is no such table, or no such column.
  const { code } = ((error as Error).cause ?? error) as { code?: string };
  if (code !== "42P01" && code !== "42703") throw error;
  console.error("The database isn't ready for this version. Run `bun run db:migrate` first");
  process.exit(1);
});
if (DATABASE_URL.startsWith("pglite:")) await freeAll(db);

const team = worker(getDb, agents);
const parts = { db: getDb, agents, poke: () => team.poke() };
const site = SITE_URL && { url: SITE_URL, agent: SITE_AGENT, dollars: SITE_DOLLARS, secret: API_KEY };
/** Where the visitors of a site come in, see src/front.ts. */
const DOOR = "/api/ai/";
const door = site && (await openFor(site, parts));
if (!site) await closeDoor(db);
const telegram =
  TELEGRAM_BOT_TOKEN &&
  (await openTelegram(
    {
      token: TELEGRAM_BOT_TOKEN,
      api: settings.TELEGRAM_API,
      allow: settings.TELEGRAM_ALLOW,
      agent: settings.TELEGRAM_AGENT,
      dollars: settings.TELEGRAM_DOLLARS,
      address: settings.PUBLIC_URL,
      secret: API_KEY,
      works: settings.AT_ONCE > 0,
    },
    parts,
  ));
// Its package only loads for whoever wants it.
const slackParts = SLACK_BOT_TOKEN && (await import("./features/channels/slack.server.ts"));
const slack =
  slackParts &&
  SLACK_SIGNING_SECRET &&
  (await slackParts.openSlack(
    {
      token: SLACK_BOT_TOKEN,
      signing: SLACK_SIGNING_SECRET,
      api: settings.SLACK_API,
      allow: settings.SLACK_ALLOW,
      agent: settings.SLACK_AGENT,
      dollars: settings.SLACK_DOLLARS,
      works: settings.AT_ONCE > 0,
    },
    parts,
  ));
const failed = (error: unknown) => console.error(error);
setInterval(() => {
  if (door) void forgetVisitors(db).catch(failed);
  if (KEEP_DAYS) void forgetTasks(db, KEEP_DAYS).catch(failed);
}, 60 * 60_000).unref();
const server = Bun.serve({
  port: PORT,
  maxRequestBodySize: 1_000_000,
  // A stream says something every five seconds, see lib/sse.ts.
  idleTimeout: 30,
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (door && pathname.startsWith(DOOR)) return door(request);
    if (telegram && pathname === PATH) return telegram.answer(request);
    if (slack && pathname === slack.path) return slack.answer(request);
    if (pathname === "/chat.js") return chatFile();
    return handle(parts, request);
  },
});
team.poke();
console.log(`${agents.size} agents on ${server.url.href}: ${[...agents.keys()].join(", ")}`);
if (telegram) console.log(`Telegram: ${settings.TELEGRAM_ALLOW.length} people may write to ${settings.TELEGRAM_AGENT}`);
if (slack) console.log(`Slack: ${settings.SLACK_ALLOW.length} people may write to ${settings.SLACK_AGENT}`);
if (SITE_URL) console.log(`Visitors of ${SITE_URL} may ask ${SITE_AGENT} at ${DOOR}`);

/** A host asks a server to stop and kills it about ten seconds later. Tasks go back after their step, and what takes
 * longer is taken over by the next server after half a minute. */
async function leave() {
  const answered = server.stop();
  console.log(`Stopping. Giving back ${team.busy()} tasks`);
  await Promise.race([
    Promise.all([team.stop(), telegram && telegram.stop(), slack && slack.stop()]),
    Bun.sleep(6_000),
  ]);
  // Requests that came in before get their answer. Whoever only listens would stay for hours, and goes to another server.
  await Promise.race([answered, Bun.sleep(1_000)]);
  process.exit(0);
}
process.once("SIGTERM", () => void leave());
process.once("SIGINT", () => void leave());
