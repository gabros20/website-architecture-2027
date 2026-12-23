import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./db.server.ts";
import * as schema from "./schema.ts";
import { seed } from "../features/catalogue/seed.server.ts"; // example

/** Postgres inside this process, for development and tests. "memory" starts empty every time, a path is kept. */
export async function openPglite(where: string): Promise<Db> {
  if (where !== "memory") mkdirSync(where, { recursive: true });
  const db = drizzle({ client: where === "memory" ? new PGlite() : new PGlite(where), schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seed(db); // example
  return db;
}
