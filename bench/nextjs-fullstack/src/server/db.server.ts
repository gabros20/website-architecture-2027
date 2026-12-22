import "server-only";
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
  return drizzle({ client: postgres(url, { max: 10, prepare: false }), schema });
}

// Next.js bundles pages and route handlers apart, so each gets its own copy of this file. They share one connection pool.
const shared = globalThis as { db?: Promise<Db> };

/** The database, connected on first use. */
export const getDb = () => (shared.db ??= connect(env().DATABASE_URL));
