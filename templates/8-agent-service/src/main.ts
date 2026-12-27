import { handle } from "./app.ts";
import { openTelegram } from "./features/channels/telegram.server.ts";
import { freeCalls } from "./features/calls/call.server.ts";
import { exchange } from "./features/calls/listen.server.ts";
import { openGithub } from "./features/channels/github.server.ts";
import { readAgents } from "./features/agents/read.server.ts";
import { setFirstKey } from "./features/callers/store.server.ts";
import { worker } from "./features/runs/start.server.ts";
import { forgetTasks, freeAll } from "./features/tasks/store.server.ts";
import { chatFile, closeDoor, forgetVisitors, openFor } from "./features/visitors/visitors.server.ts";
import { getDb } from "./server/db.server.ts";
import { env } from "./server/env.server.ts";
import { hasPrice, line } from "./server/line.server.ts";
import { listener } from "./server/listen.server.ts";
import { models } from "./server/models.server.ts";
import { speaker } from "./server/speak.server.ts";

const settings = env();
const { AGENTS, API_KEY, DATABASE_URL, DOLLARS_A_DAY, KEEP_DAYS, PORT } = settings;
const {
  GITHUB_APP_ID,
  GITHUB_APP_KEY,
  SITE_AGENT,
  SITE_DOLLARS,
  SITE_URL,
  SLACK_BOT_TOKEN,
  SLACK_SIGNING_SECRET,
  TELEGRAM_BOT_TOKEN,
} = settings;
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
if (DATABASE_URL.startsWith("pglite:")) await Promise.all([freeAll(db), freeCalls(db)]);

const team = worker(getDb, agents);
const phone = line();
if (settings.CALL_MODEL && !settings.CALL_URL && !hasPrice(settings.CALL_MODEL))
  throw new Error(`CALL_MODEL: nobody knows what "${settings.CALL_MODEL}" costs. Its price goes into line.server.ts`);
const parts = { db: getDb, agents, line: phone, poke: () => (team.poke(), calls?.poke()) };
// Only a server that stays can listen to a call. A function that only answers leaves that to the others.
const calls = phone && settings.AT_ONCE > 0 ? exchange(phone, { ...parts, poke: () => team.poke() }) : undefined;
const site = SITE_URL && { url: SITE_URL, agent: SITE_AGENT, dollars: SITE_DOLLARS, secret: API_KEY };
/** Where the visitors of a site come in, see src/front.ts. */
const DOOR = "/api/ai/";
const door = site && (await openFor(site, parts));
if (!site) await closeDoor(db);
const works = settings.AT_ONCE > 0;
const say = (name: string, people: unknown[], agent: string) =>
  console.log(`${name}: ${people.length} people may write to ${agent}`);
async function openChannels() {
  const open: { path?: string; answer?: (request: Request) => Promise<Response>; stop: () => Promise<void> }[] = [];
  if (TELEGRAM_BOT_TOKEN) {
    const { TELEGRAM_ALLOW: allow, TELEGRAM_AGENT: agent, TELEGRAM_DOLLARS: dollars, TELEGRAM_API: api } = settings;
    const voice = { listener: listener(), speaker: speaker() };
    const more = { address: settings.PUBLIC_URL, secret: API_KEY, ...voice };
    open.push(await openTelegram({ token: TELEGRAM_BOT_TOKEN, api, allow, agent, dollars, works, ...more }, parts));
    say("Telegram", allow, agent);
  }
  if (SLACK_BOT_TOKEN && SLACK_SIGNING_SECRET) {
    const { SLACK_ALLOW: allow, SLACK_AGENT: agent, SLACK_DOLLARS: dollars, SLACK_API: api } = settings;
    // Its package only loads for whoever wants it.
    const { openSlack } = await import("./features/channels/slack.server.ts");
    const more = { token: SLACK_BOT_TOKEN, signing: SLACK_SIGNING_SECRET };
    open.push(await openSlack({ ...more, api, allow, agent, dollars, works }, parts));
    say("Slack", allow, agent);
  }
  if (GITHUB_APP_ID && GITHUB_APP_KEY) {
    const { GITHUB_ALLOW: allow, GITHUB_AGENT: agent, GITHUB_DOLLARS: dollars, GITHUB_API: api } = settings;
    const more = { app: GITHUB_APP_ID, key: GITHUB_APP_KEY, repos: settings.GITHUB_REPOS };
    open.push(await openGithub({ ...more, api, allow, agent, dollars, works }, parts));
    say("GitHub", allow, agent);
  }
  return open;
}
const channels = await openChannels();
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
    const channel = channels.find(({ path }) => path === pathname);
    if (channel?.answer) return channel.answer(request);
    if (pathname === "/chat.js") return chatFile();
    return handle(parts, request);
  },
});
team.poke();
console.log(`${agents.size} agents on ${server.url.href}: ${[...agents.keys()].join(", ")}`);
if (SITE_URL) console.log(`Visitors of ${SITE_URL} may ask ${SITE_AGENT} at ${DOOR}`);

/** A host asks a server to stop and kills it about ten seconds later. Tasks go back after their step, and what takes
 * longer is taken over by the next server after half a minute. */
async function leave() {
  const answered = server.stop();
  console.log(`Stopping. Giving back ${team.busy()} tasks`);
  await Promise.race([
    Promise.all([team, ...(calls ? [calls] : []), ...channels].map((one) => one.stop())),
    Bun.sleep(6_000),
  ]);
  // Requests that came in before get their answer. Whoever only listens would stay for hours, and goes to another server.
  await Promise.race([answered, Bun.sleep(1_000)]);
  process.exit(0);
}
process.once("SIGTERM", () => void leave());
process.once("SIGINT", () => void leave());
