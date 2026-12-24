// Several servers whose clocks tick at the same moment. It needs a real, empty Postgres, see usage/race.test.ts.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "../chat/tables.server.ts";
import { startDue } from "./store.server.ts";
import { schedules } from "./tables.server.ts";

const url = process.env.RACE_URL;
let client: postgres.Sql;
let db: Db;
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 20, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
  await db.insert(user).values({ id: "zoe", name: "Zoe", email: "zoe@example.com" }).onConflictDoNothing();
});
afterAll(() => client?.end());

test.skipIf(!url)("ten servers start each of 30 schedules exactly once", async () => {
  const plan = { start: "2026-01-01", time: "08:00", repeat: "day", zone: "UTC", locale: "en" } as const;
  const one = { ...plan, userId: "zoe", title: "Ink", question: "?", model: "m", mail: false, state: "on" } as const;
  await db.insert(schedules).values(Array.from({ length: 30 }, () => ({ ...one, next: new Date() })));
  await Promise.all(Array.from({ length: 10 }, () => startDue(db)));
  const made = await db.select().from(runs).where(eq(runs.userId, "zoe"));
  expect(made).toHaveLength(30);
  const all = await db.select().from(schedules).where(eq(schedules.userId, "zoe"));
  expect(new Set(all.map((s) => s.runId)).size).toBe(30);
});
