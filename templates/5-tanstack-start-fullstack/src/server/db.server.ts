import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { env } from "./env.server.ts";
import * as schema from "./schema.ts";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

async function connect(url: string): Promise<Db> {
  if (url.startsWith("pglite:")) {
    const { openPglite } = await import("./pglite.server.ts");
    return openPglite(url.slice("pglite:".length));
  }
  // prepare: false works with every connection pooler (PgBouncer, Supabase, Neon).
  return drizzle({ client: postgres(url, { max: 10, prepare: false, idle_timeout: 20 }), schema });
}

/** Between visits a host may put the server to sleep and the database closes its connections. The server only finds
 * out when a query fails on one, and its timers slept too. So after a quiet spell, by the clock, it takes new ones. */
const QUIET = 30_000;

let db: Promise<Db> | undefined;
let used = 0;

/** The database, connected on first use. Ask for it in every request instead of keeping it. */
export function getDb(): Promise<Db> {
  const url = env().DATABASE_URL;
  const now = Date.now();
  if (now - used > QUIET && !url.startsWith("pglite:")) db = undefined;
  used = now;
  return (db ??= connect(url));
}
