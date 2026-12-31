# Long lists, search and export

A list that can grow needs pages from the first day. Page by "older than this one", not by number: page 900 is as fast as page 1, and nothing is shown twice when somebody adds a row meanwhile.

Needs [teams.md](teams.md) for its example. For a list of one person use `user_id` in place of the team.

- The columns you sort by need an index in the same order. The last one is unique, or equal rows get lost.
- Keep the position in the address (`?after=…`), so Back and a shared link work.
- Search in a small table is `ilike`. Escape `%` and `_`. From about 100,000 rows add the `pg_trgm` index.
- An export reads page by page, so it never holds the whole list in memory.

## What is in it

| | |
| --- | --- |
| Brings along | [teams](teams.md) |
| Used by | [public-api](public-api.md) |
| Pages | none |
| Tests | `src/features/teams/list.test.ts` |

## Where it stops

- There is no table on a page. The query, the search and the export are here, for the projects of a team as the example.
- It goes forward only, in one order. It knows no page numbers and no total.
- The search looks at one column.

## Build on it

- **A list of yours:** copy `list.server.ts` beside your table and change the columns, the `where` and the index. All three belong together.
- **Another order** is another index and another position in `after`. Offer two or three, not every column.
- **A total** is a query of its own, and slow in a large table. Say "more than 1,000" when that is enough.
- **Keep:** `csvLine` puts a sign before text that a spreadsheet would calculate. Export through it, never by joining strings.

## The code

```ts title="src/features/teams/list.server.ts"
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { fallback, z } from "../../lib/zod.ts";
import { inTeam } from "./store.server.ts";
import { teamProjects } from "./tables.server.ts";

/** The part of the address that says where a page starts. Anything strange means the first page. */
export const ListSearch = z.object({
  after: fallback(
    z.optional(z.string().check(z.regex(/^\d{1,13}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/))),
    undefined,
  ),
  q: fallback(z.optional(z.string().check(z.maxLength(100))), undefined),
});

const literal = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** One page, newest first. `next` starts the following one, and is null on the last. */
export async function projectsOf(
  db: Db,
  userId: string,
  teamId: string,
  { after, q }: z.infer<typeof ListSearch> = {},
  size = 50,
) {
  const [at, id] = after?.split("_") ?? [];
  const rows = await db
    .select({ id: teamProjects.id, name: teamProjects.name, createdAt: teamProjects.createdAt })
    .from(teamProjects)
    .where(
      and(
        eq(teamProjects.teamId, teamId),
        inTeam(db, userId, teamId),
        id === undefined
          ? undefined
          : sql`(${teamProjects.createdAt}, ${teamProjects.id}) < (${new Date(Number(at)).toISOString()}::timestamptz, ${id}::uuid)`,
        q === undefined ? undefined : ilike(teamProjects.name, `%${literal(q)}%`),
      ),
    )
    .orderBy(desc(teamProjects.createdAt), desc(teamProjects.id))
    .limit(size + 1);
  const last = rows.length > size ? rows[size - 1]! : null;
  return { rows: rows.slice(0, size), next: last && `${last.createdAt.getTime()}_${last.id}` };
}

/** Spreadsheets run a text that starts like a formula. A quote in front keeps it a text. */
const cell = (value: string | number | Date) => {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};
export const csvLine = (values: (string | number | Date)[]) => `${values.map(cell).join(",")}\r\n`;

/** Every project as a file. Answer with it: new Response(streamed(…), { headers: csvHeaders("projects") }) */
export async function* exportProjects(db: Db, userId: string, teamId: string) {
  // Excel reads UTF-8 only with this sign in front.
  yield `\uFEFF${csvLine(["Name", "Created"])}`;
  let after: string | undefined;
  do {
    const page = await projectsOf(db, userId, teamId, { after }, 500);
    yield page.rows.map((row) => csvLine([row.name, row.createdAt])).join("");
    after = page.next ?? undefined;
  } while (after);
}

export const csvHeaders = (name: string) => ({
  "content-type": "text/csv; charset=utf-8",
  "content-disposition": `attachment; filename="${name}.csv"`,
  "cache-control": "private, no-store",
});
```

```ts title="src/lib/streamed.ts"
/** Sends text while it is still being made. It is made only as fast as the visitor takes it, and stops when they leave. */
export function streamed(parts: AsyncIterator<string>) {
  const bytes = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await parts.next();
      if (part.done) controller.close();
      else controller.enqueue(bytes.encode(part.value));
    },
    async cancel() {
      await parts.return?.();
    },
  });
}
```

```ts title="src/features/teams/list.test.ts"
import { beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { streamed } from "../../lib/streamed.ts";
import { user } from "../account/tables.server.ts";
import { csvLine, exportProjects, ListSearch, projectsOf } from "./list.server.ts";
import { createTeam } from "./store.server.ts";
import { teamProjects } from "./tables.server.ts";

let db: Db;
let team: string;

beforeAll(async () => {
  db = await openPglite("memory");
  await db.insert(user).values([
    { id: "ada", name: "Ada", email: "ada@example.com" },
    { id: "eve", name: "Eve", email: "eve@example.com" },
  ]);
  team = (await createTeam(db, "ada", "Print")).id;
  // All at the same moment, with the microseconds of a real server. The Postgres in the tests never makes any.
  const createdAt = sql`'2026-05-04 10:00:00.123456+00'::timestamptz`;
  const many = Array.from({ length: 120 }, (_, i) => ({ teamId: team, name: `Project ${i}`, createdAt }));
  await db.insert(teamProjects).values(many);
  for (let i = 0; i < 10; i++) await db.insert(teamProjects).values({ teamId: team, name: `100% wool ${i}` });
});

test("the pages together show every row once", async () => {
  const seen: string[] = [];
  let after: string | undefined;
  do {
    const page = await projectsOf(db, "ada", team, { after }, 7);
    seen.push(...page.rows.map((row) => row.id));
    after = page.next ?? undefined;
  } while (after);
  expect(seen).toHaveLength(130);
  expect(new Set(seen).size).toBe(130);
});

test("somebody outside the team sees nothing", async () => {
  expect(await projectsOf(db, "eve", team)).toEqual({ rows: [], next: null });
});

test("a search takes % as a sign", async () => {
  expect((await projectsOf(db, "ada", team, { q: "100%" })).rows).toHaveLength(10);
  expect((await projectsOf(db, "ada", team, { q: "%" })).rows).toHaveLength(10);
});

test("a strange address opens the first page", () => {
  const id = "0190c1a2-0000-7000-8000-000000000000";
  for (const after of ["1' or 1=1", `999999999999999_${id}`, `1_${"-".repeat(36)}`, `1_${"a".repeat(36)}`])
    expect(ListSearch.parse({ after, q: ["a"] })).toEqual({ after: undefined, q: undefined });
  expect(ListSearch.parse({ after: `1777888800123_${id}` }).after).toStartWith("1777888800123_");
});

test("the export has every row, and no formula", async () => {
  const file = await new Response(streamed(exportProjects(db, "ada", team))).text();
  expect(file.trimEnd().split("\r\n")).toHaveLength(131);
  expect(csvLine(['=HYPERLINK("x")', -5])).toBe(`"'=HYPERLINK(""x"")","-5"\r\n`);
});
```
