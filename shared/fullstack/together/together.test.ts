// What one block does to the others, in a project that has them all. scripts/all-blocks.ts puts this file into the project
// in which the gate tries every block; `bun run add` doesn't bring it.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { and, eq, sql } from "drizzle-orm";
import { stripeStandIn } from "../scripts/stripe.ts";
import { give, has, left, me, spend } from "./features/access/store.server.ts";
import { leave, mayAct } from "./features/account/acting.server.ts";
import { user } from "./features/account/tables.server.ts";
import { agree } from "./features/agreed/store.server.ts";
import { answerProjects } from "./features/api/projects.server.ts";
import { createKey } from "./features/keys/store.server.ts";
import { historyOf, note } from "./features/history/store.server.ts";
import { later, runJobs } from "./features/jobs/store.server.ts";
import { jobs } from "./features/jobs/tables.server.ts";
import { limits } from "./features/limits/tables.server.ts";
import { notify } from "./features/notices/store.server.ts";
import { answerStripe, selling } from "./features/selling/events.server.ts";
import { products } from "./features/selling/products.ts";
import { buy, purchasesOf } from "./features/selling/store.server.ts";
import { restore, suspend } from "./features/staff/store.server.ts";
import { staff } from "./features/staff/tables.server.ts";
import { createProject } from "./features/teams/projects.server.ts";
import { createTeam, invite, join } from "./features/teams/store.server.ts";
import { teamMembers } from "./features/teams/tables.server.ts";
import { begin, clearUploads } from "./features/uploads/store.server.ts";
import { uploads } from "./features/uploads/tables.server.ts";
import type { Db } from "./server/db.server.ts";
import * as work from "./server/jobs.ts";
import { openPglite } from "./server/pglite.server.ts";

let db: Db;
const app = Bun.serve({ port: 0, fetch: (request) => answerStripe(request, { db, wake: () => {} }) });
const bank = stripeStandIn({ site: app.url.origin, secret: "whsec_test" });

/** The agent service: whose tasks it has, and whether it is there. */
const talks = new Map<string, string>();
/** Those that an agent is still working on. */
let working: string[] = [];
let isAway = false;
const service = Bun.serve({
  port: 0,
  fetch(request) {
    if (isAway) return new Response("", { status: 503 });
    const [who, id] = [request.headers.get("for"), new URL(request.url).pathname.split("/")[3]];
    if (request.headers.get("authorization") !== "Bearer agent-key" || !who) return new Response("", { status: 401 });
    const own = [...talks].filter(([, person]) => person === who).map(([one]) => ({ id: one }));
    // Two at a time, as the real one gives at most a hundred.
    const { searchParams } = new URL(request.url);
    const [state, before] = [searchParams.get("state"), searchParams.get("before")];
    const found = own.filter((one) => !state || (state === "working" && working.includes(one.id)));
    if (request.method === "GET")
      return Response.json({ tasks: found.slice(found.findIndex((one) => one.id === before) + 1).slice(0, 2) });
    if (!own.some((one) => one.id === id)) return Response.json({}, { status: 404 });
    if (request.method === "POST" && request.url.endsWith("/stop")) {
      working = working.filter((one) => one !== id);
      return Response.json({ id });
    }
    talks.delete(id!);
    return Response.json({ removed: id });
  },
});
/** The file store: it only hears what is deleted. */
let erased: string[] = [];
const shelf = Bun.serve({
  port: 0,
  fetch({ method, url }) {
    if (method === "DELETE") erased.push(new URL(url).pathname);
    return new Response(null, { status: method === "DELETE" ? 204 : 404 });
  },
});
Object.assign(process.env, {
  FILES_ADDRESS: `${shelf.url.origin}/files`,
  FILES_KEY_ID: "id",
  FILES_KEY: "secret",
  STRIPE_KEY: "rk_test",
  STRIPE_URL: bank.url,
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  SELLING_TO: "staff@example.com",
  AGENT_URL: service.url.origin,
  AGENT_KEY: "agent-key",
});
// A plan of its own, so that this still says something when you sell other things.
for (const name of Object.keys(products)) Reflect.deleteProperty(products, name);
Object.assign(products, { pro: { prices: ["pro_monthly"], gives: ["plan:pro"], credits: { answer: 500 } } });
afterAll(() => Promise.all([bank.stop(), app.stop(true), service.stop(true), shelf.stop(true)]));

const ada = { id: "ada", name: "Adaline Quill", email: "adaline@quill.example", emailVerified: true };
const ben = { id: "ben", name: "Ben", email: "ben@example.com", emailVerified: true };
let team: string;
let key: string;
beforeEach(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values([ada, ben, { id: "sam", name: "Sam", email: "sam@example.com", twoFactorEnabled: true }]);
  await db.insert(staff).values({ id: "sam" });
  team = (await createTeam(db, "ada", "Print")).id;
  await createProject(db, "ada", team, "Poster");
  key = await createKey(db, "ada", { name: "My script", may: "write" });
  talks.clear();
  for (const id of ["1", "2", "3"]) talks.set(id, "ada");
  talks.set("4", "ben");
  isAway = false;
  erased = [];
});

/** Does what the clock does. Mails go nowhere. */
const run = () => runJobs(db, { ...work, mail: async () => {}, tell: async () => {} });
async function buysPro() {
  const session = bank.sessions.get(
    (await buy(db, ada, { product: "pro", price: "pro_monthly", locale: "en" })).split("/").at(-1)!,
  )!;
  await bank.pay(session);
  await run();
  return bank.subscriptions.get(session.subscription!)!;
}
const viaKey = async (of = team) => {
  const headers = { authorization: `Bearer ${key}` };
  const answer = await answerProjects(new Request(`https://a.example/api/v1/projects?team=${of}`, { headers }), db);
  return answer.status === 200 ? ((await answer.json()) as { rows: unknown[] }).rows.length : answer.status;
};

test("whoever is taken out of a team reaches nothing there with an old key", async () => {
  await invite(db, "ada", team, ben.email);
  const { rows } = (await db.execute<{ id: string }>(sql`select id from invitations`)) as { rows: { id: string }[] };
  await join(db, "ben", rows[0]!.id);
  expect(await viaKey()).toBe(1);
  await db.delete(teamMembers).where(and(eq(teamMembers.userId, "ada"), eq(teamMembers.teamId, team)));
  expect(await viaKey()).toBe(0);
});

test("one key and two teams: each answer has the rows of the team that was asked for", async () => {
  const second = (await createTeam(db, "ada", "Paper")).id;
  for (const name of ["Card", "Flyer"]) await createProject(db, "ada", second, name);
  const hers = (await createTeam(db, "ben", "Ink")).id;
  await createProject(db, "ben", hers, "Secret");
  expect([await viaKey(), await viaKey(second), await viaKey(hers)]).toEqual([1, 2, 0]);
});

test("when a change fails nothing is left of it: no right, no job, no line that says it happened", async () => {
  const change = db.transaction(async (tx) => {
    await give(tx, "gift", "user:ada", { access: ["course:first"] });
    await later(tx, "forgetTasks", { userId: "ada" });
    await note(tx, { who: "user:sam", did: "give", about: "user:ada" });
    throw new Error("Too bad");
  });
  await expect(change).rejects.toThrow("Too bad");
  const lines = await historyOf(db, "user:ada");
  expect([await has(db, me("ada"), "course:first"), await db.$count(jobs), lines.length]).toEqual([false, 0, 0]);
});

test("a suspended person is out, and what they own and pay for stays as it was", async () => {
  const plan = await buysPro();
  expect(await suspend(db, "sam", "ada", "spam")).toBe(true);
  expect([await viaKey(), await mayAct(db, "ada")]).toEqual([401, false]);
  // Nobody has decided about their money, so nothing happens to it.
  await run();
  expect([plan.status, await has(db, me("ada"), "plan:pro"), talks.size]).toEqual(["active", true, 4]);
  expect(await restore(db, "sam", "ada")).toBe(true);
  expect([await viaKey(), await mayAct(db, "ada")]).toEqual([1, true]);
});

test("whoever is suspended has no agent working for them any more, and keeps what was said", async () => {
  working = ["1", "2", "3", "4"];
  isAway = true;
  expect(await suspend(db, "sam", "ada", "spam")).toBe(true);
  await run();
  isAway = false;
  expect(working).toHaveLength(4);
  await db.update(jobs).set({ runAt: new Date(0) });
  await run();
  expect(working).toEqual(["4"]);
  expect(talks.size).toBe(4);

  // Restored before the service was there again: nothing is stopped.
  expect(await restore(db, "sam", "ada")).toBe(true);
  working = ["1"];
  await suspend(db, "sam", "ada", "spam");
  await restore(db, "sam", "ada");
  await run();
  expect(working).toEqual(["1"]);
});

test("after an account is deleted its name and address are nowhere, and nobody pays or talks on", async () => {
  const plan = await buysPro();
  await invite(db, "ada", team, "zoe@example.com");
  await agree(db, "user:ada", "terms", "1");
  await note(db, { who: "user:sam", did: "look", about: "user:ada" });
  await notify(db, ["ada"], { kind: "invited", team: "Print" });
  await give(db, "gift", "user:ada", { access: ["course:first"] });
  await spend(db, { id: crypto.randomUUID(), owner: "user:ada", kind: "answer" }, null);
  const file = await begin(db, "user:ada", { name: "quill.pdf", type: "application/pdf", size: 9 });
  await begin(db, "user:ben", { name: "ben.pdf", type: "application/pdf", size: 9 });
  const before = await left(db, "user:ada", "answer");
  expect(before).toBe(499);

  await leave(db, "ada");
  // The service is away at this moment, and that is no reason to keep an account.
  isAway = true;
  await db.delete(user).where(eq(user.id, "ada"));
  await run();
  expect(talks.size).toBe(4);
  isAway = false;
  await db.update(jobs).set({ runAt: sql`now()` });
  for (let i = 0; i < 2; i++) {
    await db.delete(limits);
    await selling(db, async () => {});
    await run();
  }
  expect([...talks.values()]).toEqual(["ben"]);
  await db
    .update(uploads)
    .set({ due: sql`now()` })
    .where(eq(uploads.owner, "user:ada"));
  await clearUploads(db);
  expect(erased.toSorted()).toEqual([`/files/kept/${file.id}`, `/files/new/${file.id}`]);
  expect((await db.select().from(uploads)).map(({ owner }) => owner)).toEqual(["user:ben"]);
  expect(plan.status).toBe("canceled");
  expect(await viaKey()).toBe(401);
  // News about a purchase that nobody owns any more.
  await bank.send("customer.subscription.deleted", plan);
  await run();
  expect((await purchasesOf(db, "ada")).filter(({ state }) => state === "paid")).toEqual([]);
  expect(await db.$count(jobs)).toBe(0);

  const { rows } = (await db.execute(
    sql`select table_name as name from information_schema.tables where table_schema = 'public'`,
  )) as { rows: { name: string }[] };
  const found: string[] = [];
  for (const { name } of rows) {
    const table = sql.identifier(name);
    const [row] = (
      (await db.execute(sql`select count(*)::int as n from ${table} t where to_jsonb(t)::text ilike '%quill%'`)) as {
        rows: { n: number }[];
      }
    ).rows;
    if (row!.n) found.push(name);
  }
  expect(rows.length).toBeGreaterThan(25);
  expect(found).toEqual([]);
});

test("a conversation stays when the account did", async () => {
  await leave(db, "ada");
  // Deleting it failed after this, so there still is somebody who wants to read it.
  await run();
  expect(talks.size).toBe(4);
});
