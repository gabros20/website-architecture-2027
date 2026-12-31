import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { sql } from "drizzle-orm";
import { openPglite } from "./pglite.server.ts";
import * as schema from "./schema.ts";

test("every change of a table has its migration", async () => {
  const newest = readdirSync("drizzle/meta")
    .filter((file) => file.endsWith("_snapshot.json"))
    .toSorted()
    .at(-1)!;
  const known = (await Bun.file(`drizzle/meta/${newest}`).json()) as { id: string };
  const now: unknown = generateDrizzleJson(schema, known.id);
  // Something here? Run `bun run db:generate` and read the SQL it writes.
  expect(await generateMigration(known as never, now as never)).toEqual([]);
});

test("whatever points to another table has an index that begins with it", async () => {
  // Without one, deleting a single row over there reads this whole table, and a clearing up does that a thousand times.
  const db = await openPglite("memory");
  const { rows } = (await db.execute<{ column: string }>(sql`select c.conrelid::regclass || '.' || a.attname as "column"
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
      and i.indpred is null and i.indkey[0] = any(c.conkey)) order by 1`)) as { rows: { column: string }[] };
  expect(rows.map(({ column }) => column)).toEqual([]);
});
