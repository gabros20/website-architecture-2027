import { beforeAll, expect, spyOn, test } from "bun:test";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as acting from "../account/acting.server.ts";
import { user } from "../account/tables.server.ts";
import { createTeam } from "../teams/store.server.ts";
import { answerProjects } from "./projects.server.ts";
import { createKey, deleteKey, keysOf } from "./store.server.ts";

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
  ada = await createKey(db, "ada", "My script");
  eve = await createKey(db, "eve", "Hers");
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

test("a key stops when its person has to, and works again with them", async () => {
  const may = spyOn(acting, "mayAct").mockResolvedValue(false);
  expect((await call(ada)).status).toBe(401);
  expect(may).toHaveBeenCalledWith(db, "ada");
  may.mockRestore();
  expect((await call(ada)).status).toBe(200);
});

test("a wrong body is answered, not logged as our error", async () => {
  for (const body of ["", "{", "null", '{"team":1}', JSON.stringify({ team, name: " " })])
    expect((await call(ada, body)).status).toBe(422);
});

test("a wrong or deleted key opens nothing, and the table holds none", async () => {
  expect((await call("site_wrong")).status).toBe(401);
  const [mine] = await keysOf(db, "ada");
  await deleteKey(db, "eve", mine!.id);
  expect((await call(ada)).status).toBe(200);
  await deleteKey(db, "ada", mine!.id);
  expect((await call(ada)).status).toBe(401);
});

test("one person can't use up the server", async () => {
  const answers = await Promise.all(Array.from({ length: 130 }, () => call(eve)));
  expect(answers.filter((one) => one.status === 429).length).toBeGreaterThan(0);
});
