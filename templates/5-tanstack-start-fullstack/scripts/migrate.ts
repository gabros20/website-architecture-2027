// bun run db:migrate: brings the production database up to date. It runs before the new version starts.
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL. Development needs no migration step: its database updates itself.");

const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle({ client });
try {
  await db.transaction(async (tx) => {
    // Two deployments at once: the second waits here, then finds nothing left to do. Works through a pooler too.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('migrate'))`);
    await migrate(tx as unknown as typeof db, { migrationsFolder: join(import.meta.dirname, "../drizzle") });
  });
  console.log("✔ database is up to date");
} finally {
  await client.end();
}
