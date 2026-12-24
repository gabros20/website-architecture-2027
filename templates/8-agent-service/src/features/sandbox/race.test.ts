// Several servers look at the same command at the moment it ends. It needs a real, empty Postgres, see usage/race.test.ts.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import type { Box } from "../../server/sandbox.server.ts";
import * as schema from "../../server/schema.ts";
import { onlyPeople } from "../account/people.ts";
import { ask } from "../chat/store.server.ts";
import { runs } from "../chat/tables.server.ts";
import { operations } from "../runs/tables.server.ts";
import { lookAll } from "./store.server.ts";
import { commands } from "./tables.server.ts";

const url = process.env.RACE_URL;
let client: postgres.Sql;
let db: Db;
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 20, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
  await onlyPeople(db, "eve");
});
afterAll(async () => {
  // The servers in the next file with races would take this run for one of theirs.
  if (url) await onlyPeople(db);
  await client?.end();
});

const boxes = () => ({ look: () => Bun.sleep(50).then(() => ({ code: 0, out: "" })) }) as Partial<Box> as Box;

test.skipIf(!url)("ten servers make one result", async () => {
  const [id, threadId, until] = [crypto.randomUUID(), crypto.randomUUID(), new Date(Date.now() + 60_000)];
  await ask(db, "eve", { id, threadId, text: "?", model: "m", instructions: "" });
  await db.update(runs).set({ status: "away", until: null }).where(eq(runs.id, id));
  await db
    .insert(operations)
    .values({ runId: id, callId: "one", tool: "run_command", input: {}, status: "away", expiresAt: until });
  await db.insert(commands).values({ key: `${id}:one`, runId: id, box: "b", ref: "r", kind: "count", until });
  let made = 0;
  const endings = { count: () => Promise.resolve(++made) };
  await Promise.all(Array.from({ length: 10 }, () => lookAll(db, endings, { boxes })));
  expect(made).toBe(1);
  expect((await db.select().from(runs).where(eq(runs.id, id)))[0]!.status).toBe("working");
});
