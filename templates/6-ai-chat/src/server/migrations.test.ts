import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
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
