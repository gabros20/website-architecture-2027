import "server-only";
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

// Next.js bundles pages and route handlers apart, so each gets its own copy of this file. They share one connection pool.
const shared = globalThis as { db?: Promise<Db>; dbUsed?: number };

/** After a quiet spell, by the clock, it takes new connections: the host may have slept and the database hung up. */
const QUIET = 30_000;

/** The database, connected on first use. Ask for it in every request instead of keeping it. */
export function getDb(): Promise<Db> {
  const url = env().DATABASE_URL;
  const now = Date.now();
  if (now - (shared.dbUsed ?? 0) > QUIET && !url.startsWith("pglite:")) shared.db = undefined;
  shared.dbUsed = now;
  shared.db ??= connect(url).catch((error: unknown) => {
    // The next request tries again.
    shared.db = undefined;
    throw error;
  });
  return shared.db;
}
