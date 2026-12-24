import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { findModel } from "../../server/models.server.ts";
import { tidy } from "../chat/notes.server.ts";
import type { Part } from "../chat/part.ts";
import { tellOwner, tellPaused } from "../schedules/news.server.ts";
import { startDue } from "../schedules/store.server.ts";
import { limitsOf } from "../usage/limits.ts";
import { begin } from "./begin.server.ts";
import { toDo, type Run } from "./store.server.ts";
import { toolsOf } from "./tools.server.ts";
import { work } from "./work.server.ts";

/** Vercel ends a function after five minutes. So it gives a run back before that and asks for the next function. */
const SECONDS = process.env.VERCEL ? 150 : undefined;
/** So many runs one server picks up at a time. Questions that people ask right now don't wait for them. */
const AT_ONCE = 5;

/** Works on a run until it is over. Never fails: what goes wrong is in our log, and another server tries again. */
export async function goOn(db: Db, id: string, onPart?: (part: Part) => void) {
  try {
    let after: Parameters<typeof tidy>[1] | undefined;
    const setup = async ({ threadId, userId }: Run, name: string) => {
      const [model, limits] = [findModel(name), limitsOf(userId)];
      after = { threadId, userId, about: id, model, limits };
      return { model, tools: await toolsOf(db, userId), limits, begin };
    };
    const status = await work(db, id, setup, { onPart, seconds: SECONDS });
    if (status === "working") await next();
    await tellOwner(db, id, status);
    if (status === "done") await tidy(db, after!);
  } catch (error) {
    console.error(error);
  }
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
    await goOn(db, id).finally(() => busy.delete(id));
  });
}

const hash = (text: string) => createHash("sha256").update(text).digest();

/** For the clock of a host, and for the function before this one. It sends "Authorization: Bearer <CRON_SECRET>". */
export async function answerClock(request: Request, db: () => Promise<Db>, secret: string | undefined) {
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(given), hash(`Bearer ${secret}`))) return new Response(null, { status: 401 });
  const open = await db();
  for (const paused of await startDue(open)) await tellPaused(open, paused);
  const working = await pickUp(open);
  keepAlive(request, Promise.all(working));
  return Response.json({ working: working.length });
}
