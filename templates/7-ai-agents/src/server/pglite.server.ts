import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import type { Logger } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./db.server.ts";
import * as schema from "./schema.ts";

/** Postgres inside this process, for development and tests. "memory" starts empty every time, a path is kept. */
export async function openPglite(where: string, logger?: Logger): Promise<Db> {
  if (where !== "memory") mkdirSync(where, { recursive: true });
  const client = new PGlite({ dataDir: where === "memory" ? undefined : where, extensions: { vector } });
  const db = drizzle({ client, schema, ...(logger && { logger }) });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db;
}
