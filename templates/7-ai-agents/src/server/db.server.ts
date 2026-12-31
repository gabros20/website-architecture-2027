import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { cleanLogs } from "../lib/log.server.ts";
import { env } from "./env.server.ts";
import * as schema from "./schema.ts";

// Here, because the values of a query can only reach the log after this file was loaded.
cleanLogs();

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
/** Only a transaction. For what locks a row or changes several tables: with a plain connection the lock would be gone at
 * once, and half of the change could stay. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function connect(url: string): Promise<Db> {
  if (url.startsWith("pglite:")) {
    const { openPglite } = await import("./pglite.server.ts");
    return openPglite(url.slice("pglite:".length));
  }
  // prepare: false works with every connection pooler (PgBouncer, Supabase, Neon).
  // max counts for each running server: servers times this has to stay under the limit of the database.
  return drizzle({
    // connect_timeout: a visitor waits ten seconds for a database that is gone, and not thirty.
    client: postgres(url, {
      max: env().DATABASE_CONNECTIONS ?? 10,
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10,
    }),
    schema,
  });
}

/** Between visits a host may put the server to sleep and the database closes its connections. The server only finds
 * out when a query fails on one, and its timers slept too. So after a quiet spell, by the clock, it takes new ones.
 * The old ones close by themselves: idle_timeout. */
const QUIET = 30_000;

let open: Promise<Db> | undefined;
let used = 0;

/** The database, connected on first use. Ask for it in every request instead of keeping it. */
export function getDb(): Promise<Db> {
  const url = env().DATABASE_URL;
  const now = Date.now();
  if (now - used > QUIET && !url.startsWith("pglite:")) open = undefined;
  used = now;
  open ??= connect(url).catch((error: unknown) => {
    // The next request tries again.
    open = undefined;
    throw error;
  });
  return open;
}
