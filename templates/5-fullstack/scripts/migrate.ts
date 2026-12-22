// bun run db:migrate: brings the production database up to date. It runs before the new version starts.
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../src/server/schema.ts";
import { seed } from "../src/server/seed.server.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL. Development needs no migration step: its database updates itself.");

const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle({ client, schema });
await migrate(db, { migrationsFolder: join(import.meta.dirname, "../drizzle") });
await seed(db);
await client.end();
console.log("✔ database is up to date");
