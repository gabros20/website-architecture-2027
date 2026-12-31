import { count, isNotNull, max, min, or } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { kindOf } from "../faults/read.ts";
import { openFaults } from "../faults/store.server.ts";
import { hasSecret } from "../jobs/http.server.ts";
import { LATE, lateJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { allow } from "../limits/store.server.ts";
import { troubles, type Watch } from "../watch/store.server.ts";
import type { Repair } from "./repairs.server.ts";

const started = new Date();
/** More than this in an hour, and somebody goes round in circles. */
const MOST = 6;

/** How things are. No names, no addresses and no text of a visitor: this is read by a model somewhere else. */
export async function stateOf(db: Db, repairs: Record<string, Repair>, watches: Record<string, Watch>) {
  const failing = await db
    .select({ kind: jobs.kind, error: jobs.error, count: count(), tries: max(jobs.tries), since: min(jobs.due) })
    .from(jobs)
    .where(or(isNotNull(jobs.error), LATE))
    .groupBy(jobs.kind, jobs.error)
    .limit(20);
  const wrong = await troubles(db, watches);
  return {
    ok: (await lateJobs(db)) === 0 && !wrong.length,
    now: new Date(),
    started,
    jobs: failing.map(({ error, ...more }) => ({ ...more, error: error && kindOf(error) })),
    faults: (await openFaults(db)).map(({ kind, what: _, ...more }) => ({ what: kind, ...more })),
    wrong,
    // Only names. What a setting says is nobody's business.
    unset: Object.entries(env()).flatMap(([name, value]) => (value === undefined ? [name] : [])),
    repairs: Object.entries(repairs).map(([name, { about }]) => ({ name, about })),
  };
}

interface Options {
  db: Db;
  key: string | undefined;
  repairs: Record<string, Repair>;
  watches: Record<string, Watch>;
  wake: () => void;
}

/** The door for an agent that looks after this app: GET says how things are, POST {"repair": "<name>"} does one thing
 * of the list in server/repairs.ts. Its key opens nothing else. */
export async function answerOps(request: Request, { db, key, repairs, watches, wake }: Options) {
  if (!hasSecret(request, key)) return new Response(null, { status: 401 });
  if (request.method === "GET") return Response.json(await stateOf(db, repairs, watches));
  const { repair: name } = (await request.json().catch(() => ({}))) as { repair?: unknown };
  const repair = typeof name === "string" && Object.hasOwn(repairs, name) ? repairs[name] : undefined;
  if (!repair) return Response.json({ said: "There is no such repair" }, { status: 404 });
  if (!(await allow(db, `repair:${String(name)}`, { most: MOST, seconds: 3600 })))
    return Response.json({ said: "That was done too often in this hour" }, { status: 429 });
  const said = await repair.run(db);
  console.info(`REPAIR ${String(name)}: ${said}`);
  wake();
  return Response.json({ said });
}
