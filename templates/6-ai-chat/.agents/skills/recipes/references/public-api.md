# A public API and API keys

Your own pages use server functions or actions. An address in `api/` is for programs: scripts of your customers, other services, a phone app.

Needs [teams.md](teams.md), [lists.md](lists.md) and [limits.md](limits.md) for its example.

- A key works like the person who made it, so everything goes through the same `store.server.ts` with that person's id.
- Show a key once and keep only its hash. A copy of your database then opens nothing.
- The key goes into the `Authorization` header. A cookie never counts here, so no other site can use it.
- What you publish stays. Put `/v1/` into the address, add fields freely, never rename or remove one.
- **A phone app** signs people in with the `bearer` plugin of Better Auth in `auth.server.ts`. The answer to a sign-in carries the token in `set-auth-token`, the app keeps it in the keychain and sends it as `Authorization: Bearer …`. `getSession` then knows the person, and so does everything built on it.

## What is in it

| | |
| --- | --- |
| Brings along | [limits](limits.md), [lists](lists.md), [teams](teams.md) |
| Pages | none |
| Tables | `api_keys` |
| To call from your code | `createKey`, `deleteKey`, `keysOf`, `personOf` |
| Tests | `src/features/api/projects.test.ts` |

## Where it stops

- One address stands here as the example, for the projects of a team.
- There is no page to make a key. `createKey`, `keysOf` and `deleteKey` wait for yours.
- A key may do whatever its person may do, and it doesn't run out.
- It answers when it is asked. It tells other services nothing by itself.

## Build on it

- **Another address:** copy `projects.server.ts`. Person, limit, input, then the same `store.server.ts` that your pages use.
- **A key that only reads** is a column in `api_keys` that `personOf` gives back with the person, and a question in each address that writes.
- **A key that ends** is a date in the same table and in the `where` of `personOf`.
- **Telling others** is a job for each receiver, signed as in [webhooks.md](webhooks.md), so a receiver that is down gets it later.
- **Keep:** what is under `/v1/` only grows, and every address asks `personOf`: it also knows who is suspended.

## The code

```ts title="src/features/api/tables.server.ts"
import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import { user } from "../account/tables.server.ts";

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    hash: text().notNull().unique(),
    createdAt: created,
  },
  (t) => [index().on(t.userId)],
);
```

```ts title="src/features/api/store.server.ts"
import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { mayAct } from "../account/acting.server.ts";
import { apiKeys } from "./tables.server.ts";

// A fast hash is right here: the key is random and long, so there is nothing to guess.
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** Makes a key. This is the only time anybody sees it. */
export async function createKey(db: Db, userId: string, name: string) {
  // The start of it lets people and secret scanners recognise a key that leaked.
  const key = `site_${randomBytes(32).toString("base64url")}`;
  await db.insert(apiKeys).values({ userId, name, hash: hash(key) });
  return key;
}

export const keysOf = (db: Db, userId: string) =>
  db
    .select({ id: apiKeys.id, name: apiKeys.name, createdAt: apiKeys.createdAt })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId));

export const deleteKey = (db: Db, userId: string, id: string) =>
  db.delete(apiKeys).where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId)));

/** Whose key came with this request, or null. Null also when that person may not act right now. */
export async function personOf(db: Db, request: Request) {
  const key = /^Bearer (site_[\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!key) return null;
  const [row] = await db
    .select({ userId: apiKeys.userId })
    .from(apiKeys)
    .where(eq(apiKeys.hash, hash(key)));
  return row && (await mayAct(db, row.userId)) ? row.userId : null;
}
```

```ts title="src/features/api/projects.server.ts"
import type { Db } from "../../server/db.server.ts";
import { z } from "../../lib/zod.ts";
import { ListSearch, projectsOf } from "../teams/list.server.ts";
import { createProject } from "../teams/store.server.ts";
import { allow } from "../limits/store.server.ts";
import { personOf } from "./store.server.ts";

const Team = z.uuid();
const NewProject = z.object({ team: Team, name: z.string().check(z.trim(), z.minLength(1), z.maxLength(200)) });

const no = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "private, no-store" } });

/** GET /api/v1/projects?team=…&after=… and POST /api/v1/projects { team, name } */
export async function answerProjects(request: Request, db: Db) {
  const userId = await personOf(db, request);
  if (!userId) return no(401, "This needs a valid API key");
  if (!(await allow(db, `api:${userId}`, { most: 120, seconds: 60 })))
    return no(429, "Too many requests, wait a minute");

  if (request.method === "GET") {
    const search = Object.fromEntries(new URL(request.url).searchParams);
    const team = Team.safeParse(search.team);
    if (!team.success) return no(422, "team has to be the id of a team");
    return Response.json(await projectsOf(db, userId, team.data, ListSearch.parse(search)));
  }
  const input = NewProject.safeParse(await request.json().catch(() => null));
  if (!input.success) return no(422, "Send { team, name }");
  const made = await createProject(db, userId, input.data.team, input.data.name);
  return made ? Response.json(made, { status: 201 }) : no(404, "There is no such team");
}
```

```ts title="src/features/api/projects.test.ts"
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
```
