// Several servers bring the same plans on at the same moment. It needs a real, empty Postgres, see usage/race.test.ts.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { Db } from "../../server/db.server.ts";
import * as schema from "../../server/schema.ts";
import { user } from "../account/tables.server.ts";
import { runs } from "../chat/tables.server.ts";
import { advance, advanceFor, makePlan } from "./plans.server.ts";
import { plans, tasks } from "./tables.server.ts";

const url = process.env.RACE_URL;
let client: postgres.Sql;
let db: Db;
beforeAll(async () => {
  if (!url) return;
  client = postgres(url, { max: 20, onnotice: () => {} });
  const real = drizzle({ client, schema });
  await migrate(real, { migrationsFolder: "drizzle" });
  db = real;
  await db.insert(user).values({ id: "tom", name: "Tom", email: "tom@example.com" }).onConflictDoNothing();
});
afterAll(() => client?.end());

test.skipIf(!url)("ten servers start each task once, and the last helper ends the plan", async () => {
  const steps = Array.from({ length: 8 }, (_, i) => ({ title: `${i}`, task: "Look" }));
  const last = { title: "Last", task: "Sum up", after: steps.map((_, i) => i + 1) };
  const { id } = await makePlan(db, { userId: "tom", title: "P", model: "m", steps: [...steps, last] });
  await Promise.all(Array.from({ length: 10 }, () => advance(db, id)));
  const mine = async () =>
    (await db.select().from(tasks).where(eq(tasks.planId, id))).flatMap((task) => task.runId ?? []);
  const first = await mine();
  expect(first).toHaveLength(8);
  expect(await db.select().from(runs).where(eq(runs.userId, "tom"))).toHaveLength(8);
  // All of them end at the same moment. Whoever is last sees it, so nobody has to wait for the clock.
  const end = async (run: string) => {
    await db.update(runs).set({ status: "done" }).where(eq(runs.id, run));
    await advanceFor(db, run);
  };
  await Promise.all(first.map(end));
  const all = await mine();
  expect(all).toHaveLength(9);
  expect(await db.select().from(runs).where(inArray(runs.id, all))).toHaveLength(9);
  await end(all.find((run) => !first.includes(run))!);
  expect((await db.select().from(plans).where(eq(plans.id, id)))[0]!.state).toBe("over");
});
