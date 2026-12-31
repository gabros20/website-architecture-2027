import { beforeAll, expect, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { createKey } from "../keys/store.server.ts";
import { createTeam } from "../teams/store.server.ts";
import { answerProjects } from "./projects.server.ts";

let db: Db;
let team: string;
let ada: string;
let eve: string;

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
  team = (await createTeam(db, "ada", "Print")).id;
  ada = await createKey(db, "ada", { name: "My script", may: "write" });
  eve = await createKey(db, "eve", { name: "Hers", may: "write" });
});

const call = (key: string, body?: string) =>
  answerProjects(
    new Request(`https://site.example/api/v1/projects?team=${team}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: `Bearer ${key}` },
      ...(body !== undefined && { body }),
    }),
    db,
  );

test("a key does what its person may do, and nothing more", async () => {
  const wanted = JSON.stringify({ team, name: "Poster" });
  expect((await call(ada, wanted)).status).toBe(201);
  expect((await call(eve, wanted)).status).toBe(404);
  const list = (await (await call(ada)).json()) as { rows: { name: string }[] };
  expect(list.rows.map((row) => row.name)).toEqual(["Poster"]);
  expect(await (await call(eve)).json()).toEqual({ rows: [], next: null });
});

test("a wrong body is answered, not logged as our error", async () => {
  for (const body of ["", "{", "null", '{"team":1}', JSON.stringify({ team, name: " " })])
    expect((await call(ada, body)).status).toBe(422);
});

test("without a key it answers nothing", async () => {
  expect((await call("site_wrong")).status).toBe(401);
});

test("one person can't use up the server", async () => {
  const answers = await Promise.all(Array.from({ length: 130 }, () => call(eve)));
  expect(answers.filter((one) => one.status === 429).length).toBeGreaterThan(0);
});

test("a key that only reads finds the projects and adds none", async () => {
  const reads = await createKey(db, "ada", { name: "Report", may: "read" });
  expect((await call(reads)).status).toBe(200);
  const count = async () => ((await (await call(ada)).json()) as { rows: unknown[] }).rows.length;
  const before = await count();
  expect((await call(reads, JSON.stringify({ team, name: "Flyer" }))).status).toBe(401);
  expect(await count()).toBe(before);
});
