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
