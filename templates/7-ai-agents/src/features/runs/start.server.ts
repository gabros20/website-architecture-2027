import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { findModel } from "../../server/models.server.ts";
import { tidy } from "../chat/notes.server.ts";
import type { Part } from "../chat/part.ts";
import { tellOwner, tellPaused } from "../schedules/news.server.ts";
import { startDue } from "../schedules/store.server.ts";
import { advanceAll, advanceFor, limitOf, planOf } from "../team/plans.server.ts";
import { helperIn, toolsOfHelper } from "../team/store.server.ts";
import { limitsOf } from "../usage/limits.ts";
import { begin } from "./begin.server.ts";
import { toDo, type Run } from "./store.server.ts";
import { toolsOf } from "./tools.server.ts";
import { work } from "./work.server.ts";

/** Vercel ends a function after five minutes. So it gives a run back before that and asks for the next function. */
const SECONDS = process.env.VERCEL ? 150 : undefined;
/** So many runs one server picks up at a time. Questions that people ask right now don't wait for them. */
const AT_ONCE = 5;

/** Works on a run until it is over, and on what it leaves to do. Never fails: what goes wrong is in our log, and another
 * server tries again. */
export async function goOn(db: Db, id: string, onPart?: (part: Part) => void) {
  if (await one(db, id, onPart)) await moveOn(db);
}

/** Works on one run. True when others can go on now: its helpers, or whoever waits for it. */
async function one(db: Db, id: string, onPart?: (part: Part) => void) {
  try {
    let after: Parameters<typeof tidy>[1] | undefined;
    let team = false;
    const setup = async ({ threadId, userId }: Run, name: string) => {
      const [model, limits] = [findModel(name), limitsOf(userId)];
      const [tools, helper, plan] = [
        await toolsOf(db, userId),
        await helperIn(db, userId, threadId),
        await planOf(db, id),
      ];
      team = !!plan;
      if (plan) limits.push(limitOf(plan));
      after = { threadId, userId, about: id, model, limits };
      return helper ? { model, tools: toolsOfHelper(tools, helper.tools), limits } : { model, tools, limits, begin };
    };
    const status = await work(db, id, setup, { onPart, seconds: SECONDS });
    if (status === "working") await next();
    await tellOwner(db, id, status);
    if (status === "done") await tidy(db, after!);
    if (team) await advanceFor(db, id);
    return team || status === "away";
  } catch (error) {
    console.error(error);
    return false;
  }
}

/** Takes what waits for a server. On Vercel the time of this function is nearly over, so another one does it. */
export async function moveOn(db: Db): Promise<void> {
  if (process.env.VERCEL && env().CRON_SECRET) await next();
  else await Promise.all(await pickUp(db));
}

/** Starts another function that takes the runs that wait. */
async function next() {
  const { SITE_URL, CRON_SECRET } = env();
  if (CRON_SECRET) await fetch(`${SITE_URL}/api/runs`, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
}

/** Vercel stops a function when its visitor leaves, unless it is told to wait. */
export const keepAlive = (request: Request, working: Promise<unknown>) =>
  (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(working);

const busy = new Set<string>();

/** Takes the runs that nobody works on: a server died, or gave them back. */
export async function pickUp(db: Db) {
  const free = AT_ONCE - busy.size;
  const ids = free > 0 ? (await toDo(db, free)).filter((id) => !busy.has(id)) : [];
  return ids.map(async (id) => {
    busy.add(id);
    const more = await one(db, id).finally(() => busy.delete(id));
    if (more) await moveOn(db);
  });
}

const hash = (text: string) => createHash("sha256").update(text).digest();

/** For the clock of a host, and for the function before this one. It sends "Authorization: Bearer <CRON_SECRET>". */
export async function answerClock(request: Request, db: () => Promise<Db>, secret: string | undefined) {
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(given), hash(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  const open = await db();
  for (const paused of await startDue(open)) await tellPaused(open, paused);
  await advanceAll(open);
  const working = await pickUp(open);
  keepAlive(request, Promise.all(working));
  return Response.json({ working: working.length });
}
