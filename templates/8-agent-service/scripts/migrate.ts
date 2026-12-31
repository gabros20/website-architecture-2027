// bun run db:migrate: brings the production database up to date. It runs before the new version starts.
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Everything that is new, or nothing. A change of a table needs it for itself, and while it waits for that, everybody
 * who only wants to read waits behind it: one slow query and the site stands still. So it waits `patience` milliseconds,
 * lets the others through and tries again. */
export async function bringUp(
  url: string,
  migrationsFolder: string,
  { patience = 3000, tries = 20, pause = 2000 }: { patience?: number; tries?: number; pause?: number } = {},
) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle({ client });
  const once = () =>
    db.transaction(async (tx) => {
      // Two deployments at once: the second waits here, then finds nothing left to do. Works through a pooler too.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('migrate'))`);
      await tx.execute(sql`select set_config('lock_timeout', ${String(patience)}, true)`);
      const began = performance.now();
      await migrate(tx as unknown as typeof db, { migrationsFolder });
      return performance.now() - began;
    });
  try {
    for (let i = 1; ; i++) {
      try {
        const took = await once();
        if (took > 1000)
          console.warn(
            `  It took ${(took / 1000).toFixed(1)} s. Whoever needed one of its tables waited until the end.`,
          );
        return;
      } catch (error) {
        const { code } = ((error as Error).cause ?? error) as { code?: string };
        if (code !== "55P03") throw error;
        const { message } = error as Error;
        if (i >= tries)
          throw new Error(`A table was busy ${tries} times, so nothing has changed. ${message}`, { cause: error });
        console.warn(`  A table is busy. Trying again, ${i} of ${tries}. ${message.slice(0, 200)}`);
        await Bun.sleep(pause);
      }
    }
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL. Development needs no migration step: its database updates itself.");
  await bringUp(url, join(import.meta.dirname, "../drizzle"));
  console.log("✔ database is up to date");
}
