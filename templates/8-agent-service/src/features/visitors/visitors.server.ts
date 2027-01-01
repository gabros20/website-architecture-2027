import { createHmac } from "node:crypto";
import { join } from "node:path";
import { and, eq, lt, notExists, sql } from "drizzle-orm";
import { handle, type Parts } from "../../app.ts";
import { front } from "../../front.ts";
import type { Agent } from "../agents/read.server.ts";
import { user } from "../account/tables.server.ts";
import { setKey, VISITORS } from "../callers/store.server.ts";
import { callers } from "../callers/tables.server.ts";
import { threads } from "../chat/tables.server.ts";
import type { Db } from "../../server/db.server.ts";

/** After so many days without a word a visitor and everything they asked are deleted. */
const DAYS = 30;

interface Site {
  url: string;
  agent: string;
  /** For all visitors, in a day. One of them can use up a quarter of it. */
  dollars: number;
  /** The first key of the service. */
  secret: string;
}

/** The first tool that a stranger from the street must not reach, in this agent or in one that it can ask. */
function closed({ name, has, team }: Agent, agents: Map<string, Agent>): string | undefined {
  const own = Object.entries(has).find(([tool, { risk, gives }]) =>
    tool === "ask_agent" ? false : risk !== "read" || gives?.includes("private"),
  );
  if (own) return `${name}/${own[0]}`;
  return team.map((other) => closed(agents.get(other)!, agents)).find(Boolean);
}

/** Opens the door for the visitors of one site. Every copy of the service makes the same key, so none of them locks out
 * the others, and nobody has to write it down. */
export async function openFor({ url, agent, dollars, secret }: Site, parts: Parts) {
  const found = parts.agents.get(agent);
  if (!found) throw new Error(`SITE_AGENT: there is no agent "${agent}"`);
  const tool = closed(found, parts.agents);
  if (tool)
    throw new Error(
      `SITE_AGENT: ${tool} changes something or shows what isn't for everybody, so visitors can't have "${agent}"`,
    );
  const key = createHmac("sha256", secret).update(VISITORS).digest("hex");
  await setKey(await parts.db(), VISITORS, key, ["read", "work", "for"], dollars, { agents: [agent] });
  return front({
    service: (request) => (new URL(request.url).pathname === "/chat.js" ? chatFile() : handle(parts, request)),
    key,
    agent,
    site: new URL(url).origin,
    dollars: found.dollars,
    day: dollars / 4,
  });
}

export const forgetVisitors = async (db: Db, days = DAYS) => {
  const old = sql`now() - interval '1 day' * ${days}`;
  const active = db
    .select({ id: threads.id })
    .from(threads)
    .where(and(eq(threads.userId, user.id), sql`${threads.updatedAt} >= ${old}`));
  const gone = await db
    .delete(user)
    .where(and(eq(user.caller, VISITORS), lt(user.createdAt, old), notExists(active)))
    .returning({ id: user.id });
  return gone.length;
};

/** When the door is closed again, its key opens nothing. */
export const closeDoor = (db: Db) => db.update(callers).set({ hash: null }).where(eq(callers.name, VISITORS));

let made: Promise<string> | undefined;
/** The chat window as one file. The build has made it, and in development it is made with the first look. */
export async function chatFile() {
  const built = Bun.file(join(import.meta.dirname, "chat.js"));
  made ??= (await built.exists()) ? built.text() : makeChat();
  return new Response(await made, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function makeChat() {
  const { outputs } = await Bun.build({
    entrypoints: [join(import.meta.dirname, "../../../chat/chat.ts")],
    target: "browser",
    minify: true,
  });
  return outputs[0]!.text();
}
