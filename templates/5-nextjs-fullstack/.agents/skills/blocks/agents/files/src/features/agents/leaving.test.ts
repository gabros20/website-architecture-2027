import { afterAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { leave } from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { forgetTasks } from "./jobs.server.ts";

// Stands in for the service. A helper goes with the task that asked it, as there.
let talks: { id: string; of: string; parent?: string }[] = [];
let isAway = false;
const service = Bun.serve({
  port: 0,
  fetch(request) {
    if (isAway) return new Response("", { status: 503 });
    const own = talks.filter(({ of }) => of === request.headers.get("for"));
    if (request.method === "GET") return Response.json({ tasks: own.slice(0, 2) });
    const id = new URL(request.url).pathname.split("/")[3];
    const isThere = own.some((one) => one.id === id);
    talks = talks.filter((one) => one.id !== id && one.parent !== id);
    return Response.json({}, { status: isThere ? 200 : 404 });
  },
});
Object.assign(process.env, { AGENT_URL: service.url.origin, AGENT_KEY: "the-key" });
afterAll(() => service.stop(true));

let db: Db;
beforeEach(async () => {
  isAway = false;
  talks = [
    { id: "1", of: "ann" },
    { id: "2", of: "ann", parent: "1" },
    { id: "3", of: "ann" },
    { id: "4", of: "bob" },
  ];
  db = await openPglite("memory");
  await db.insert(user).values({ id: "ann", name: "Ann", email: "ann@example.com" });
  await leave(db, "ann");
});
const run = () => runJobs(db, { forgetTasks });

test("what somebody said goes with their account, and nobody else's", async () => {
  await db.delete(user);
  expect(await run()).toBe(1);
  expect(talks.map(({ id }) => id)).toEqual(["4"]);
});

test("while the service is away it waits, and so it does while the account is still there", async () => {
  expect(await run()).toBe(0);
  await db.delete(user);
  isAway = true;
  await db.update(jobs).set({ runAt: new Date(0) });
  expect(await run()).toBe(0);
  expect([talks.length, await db.$count(jobs)]).toEqual([4, 1]);
});
