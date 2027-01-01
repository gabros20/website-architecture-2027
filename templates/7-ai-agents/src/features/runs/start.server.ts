import { setTimeout as sleep } from "node:timers/promises";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { z } from "../../lib/zod.ts";
import { env } from "../../server/env.server.ts";
import { findModel } from "../../server/models.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { buildIn, limitOfBuild } from "../builds/store.server.ts";
import { builderTools } from "../builds/tools.server.ts";
import { tidy } from "../chat/notes.server.ts";
import type { Part } from "../chat/part.ts";
import { tellOwner, tellPaused } from "../schedules/news.server.ts";
import { startDue } from "../schedules/store.server.ts";
import { lookAll } from "../sandbox/store.server.ts";
import { advanceAll, advanceFor, limitOf, planOf } from "../team/plans.server.ts";
import { helperIn, toolsOfHelper } from "../team/store.server.ts";
import { parts } from "../parts.ts";
import { limitsOf } from "../usage/limits.ts";
import { begin } from "./begin.server.ts";
import { expire, fold, toDo, type Run } from "./store.server.ts";
import { endings, toolsOf } from "./tools.server.ts";
import { sendTraces } from "./trace.server.ts";
import { work } from "./work.server.ts";

/** Vercel ends a function after five minutes. So it gives a run back before that and asks for the next function. */
const SECONDS = process.env.VERCEL ? 150 : undefined;
/** So many runs one server picks up at a time. Questions that people ask right now don't wait for them. */
const AT_ONCE = 5;

/** The host wants to stop this server. Its runs go back, and the next one goes on with them at once. */
const leaving = new AbortController();
process.once("SIGTERM", () => leaving.abort());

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
      const [model, limits] = [findModel(name), await limitsOf(db, userId)];
      const [tools, helper, plan] = [
        await toolsOf(db, userId),
        await helperIn(db, userId, threadId),
        await planOf(db, id),
      ];
      team = !!plan;
      if (plan) limits.push(limitOf(plan));
      const may = () => mayAct(db, userId);
      const build = await buildIn(db, threadId);
      if (build) limits.push(limitOfBuild(build.id));
      after = { threadId, userId, about: id, model, limits };
      if (build) return { model, tools: builderTools(build), limits, steps: 120, may };
      return helper
        ? { model, tools: toolsOfHelper(tools, helper.tools), limits, may }
        : { model, tools, limits, begin, may };
    };
    const status = await work(db, id, setup, { onPart, seconds: SECONDS, leave: leaving.signal });
    if (status === "working") await next();
    await tellOwner(db, id, status);
    if (status === "done") await tidy(db, after!);
    if (team) await advanceFor(db, id);
    // Nobody looks between two visits there, so this function stays and does.
    if (process.env.VERCEL && status === "away") await watch(db, id);
    return team || status === "away";
  } catch (error) {
    console.error(`Run ${id}:`, error);
    return false;
  }
}

/** Takes what waits for a server. On Vercel the time of this function is nearly over, so another one does it, and only
 * when something waits: a function that always calls the next one never ends, and each of them costs money. */
export async function moveOn(db: Db): Promise<void> {
  if (!process.env.VERCEL || !env().CRON_SECRET) await Promise.all(await pickUp(db));
  else if ((await toDo(db, busy.size + 1)).some((id) => !busy.has(id))) await next();
}

/** Waits for the commands of one run in their sandbox. When the time of this function is over, another one goes on. */
async function watch(db: Db, runId: string) {
  for (const end = Date.now() + 100_000; await lookAll(db, endings, { runId }); await sleep(2_000))
    if (Date.now() > end) {
      await next(`?watch=${runId}`);
      return;
    }
}

/** Starts another function that takes the runs that wait. */
async function next(what = "") {
  const { SITE_URL, CRON_SECRET } = env();
  if (CRON_SECRET) await fetch(`${SITE_URL}/api/runs${what}`, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
}

/** Vercel stops a function when its visitor leaves, unless it is told to wait. */
export const keepAlive = (request: Request, working: Promise<unknown>) =>
  (request as { waitUntil?: (promise: Promise<unknown>) => void }).waitUntil?.(working);

const busy = new Set<string>();

/** Takes the runs that nobody works on: a server died, or gave them back. */
export async function pickUp(db: Db) {
  if (leaving.signal.aborted) return [];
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
  if (parts.schedules) for (const paused of await startDue(open)) await tellPaused(open, paused);
  await expire(open);
  await fold(open);
  await advanceAll(open);
  const working = await pickUp(open);
  const watched = z.uuid().safeParse(new URL(request.url).searchParams.get("watch"));
  const traces = sendTraces(open).catch((error: unknown) => console.error(error));
  // The sandbox can be slow, and the clock doesn't wait for it.
  const looking = (watched.success ? watch(open, watched.data) : lookAll(open, endings))
    .then(() => moveOn(open))
    .catch((error: unknown) => console.error(error));
  keepAlive(request, Promise.all([...working, looking, traces]));
  return Response.json({ working: working.length });
}
