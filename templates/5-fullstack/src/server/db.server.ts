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

let db: Promise<Db> | undefined;

/** The database, connected on first use. */
export const getDb = () => (db ??= connect(env().DATABASE_URL));
