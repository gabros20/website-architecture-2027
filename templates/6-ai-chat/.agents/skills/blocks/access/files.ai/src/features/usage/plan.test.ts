import { expect, test } from "bun:test";
import { openPglite } from "../../server/pglite.server.ts";
import { end, give } from "../access/store.server.ts";
import { user } from "../account/tables.server.ts";
import { DOLLAR } from "./cost.ts";
import { limitsOf } from "./limits.ts";
import { hold, settle } from "./store.server.ts";

test("a plan raises the limits at once, and only for whoever has it", async () => {
  const db = await openPglite("memory");
  await db.insert(user).values({ id: "ada", name: "Ada", email: "ada@example.com" });
  const most = async (id: string) => (await limitsOf(db, id)).map((limit) => limit.most / DOLLAR);
  const ask = async (dollars: number) => hold(db, "ada", await limitsOf(db, "ada"), dollars * DOLLAR);
  const first = await ask(1);
  if (first.ok) await db.transaction((tx) => settle(tx, first.id, DOLLAR));
  expect([first.ok, (await ask(1)).ok]).toEqual([true, false]);
  await give(db, "staff:anna", "user:ada", { access: ["plan:pro"] });
  expect([await most("ada"), await most("ben")]).toEqual([
    [5, 25, 50],
    [1, 5, 50],
  ]);
  // What was spent before still counts.
  expect([(await ask(4)).ok, (await ask(1)).ok]).toEqual([true, false]);
  await end(db, "staff:anna", "over");
  expect(await most("ada")).toEqual([1, 5, 50]);
});
