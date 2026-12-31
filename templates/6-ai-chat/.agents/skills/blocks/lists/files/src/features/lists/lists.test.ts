import { beforeAll, expect, test } from "bun:test";
import { and, eq, sql } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { created } from "../../server/columns.ts";
import type { Db } from "../../server/db.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { csvAnswer, csvLine, csvOf } from "./csv.ts";
import { contains, ListSearch, newest, older, pageOf } from "./page.server.ts";

// A table of this test alone. The block has none.
const rows = pgTable("listed", { id: uuid().primaryKey().defaultRandom(), name: text().notNull(), createdAt: created });
let db: Db;

beforeAll(async () => {
  db = await openPglite("memory");
  await db.execute(
    sql`create table listed (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz(3) not null default now())`,
  );
  // All at the same moment, with the microseconds of a real server. The Postgres in the tests never makes any.
  const createdAt = sql`'2026-05-04 10:00:00.123456+00'::timestamptz`;
  await db.insert(rows).values(Array.from({ length: 120 }, (_, i) => ({ name: `Row ${i}`, createdAt })));
  for (let i = 0; i < 10; i++) await db.insert(rows).values({ name: `100% wool ${i}` });
});

const page = async ({ after, q }: ListSearch, size = 50) =>
  pageOf(
    await db
      .select()
      .from(rows)
      .where(and(older(rows.createdAt, rows.id, after), contains(rows.name, q)))
      .orderBy(...newest(rows.createdAt, rows.id))
      .limit(size + 1),
    size,
  );

test("the pages together show every row once", async () => {
  const seen: string[] = [];
  let after: string | undefined;
  do {
    const one = await page({ after }, 7);
    seen.push(...one.rows.map((row) => row.id));
    after = one.next ?? undefined;
  } while (after);
  expect(seen).toHaveLength(130);
  expect(new Set(seen).size).toBe(130);
});

test("somebody writes and deletes while another one reads on, and nothing comes twice or is left out", async () => {
  const first = await page({}, 60);
  const [added] = await db.insert(rows).values({ name: "Late" }).returning();
  // The row that the position names. The next page starts after its place, whether it is still there or not.
  const last = first.rows.at(-1)!;
  await db.delete(rows).where(eq(rows.id, last.id));
  const second = await page({ after: first.next! }, 100);
  await db.insert(rows).values(last);
  await db.delete(rows).where(eq(rows.id, added!.id));
  const seen = [...first.rows, ...second.rows].map((row) => row.id);
  expect([seen.length, new Set(seen).size, seen.includes(added!.id)]).toEqual([130, 130, false]);
});

test("a last page that is exactly full has no other one after it", async () => {
  expect((await page({}, 130)).next).toBeNull();
  expect((await page({}, 129)).next).not.toBeNull();
});

test("a search takes % as a sign", async () => {
  expect((await page({ q: "100%" })).rows).toHaveLength(10);
  expect((await page({ q: "%" })).rows).toHaveLength(10);
});

test("a strange address opens the first page", () => {
  const id = "0190c1a2-0000-7000-8000-000000000000";
  for (const after of ["1' or 1=1", `999999999999999_${id}`, `1_${"-".repeat(36)}`, `1_${"a".repeat(36)}`])
    expect(ListSearch.parse({ after, q: ["a"] })).toEqual({ after: undefined, q: undefined });
  expect(ListSearch.parse({ after: `1777888800123_${id}` }).after).toStartWith("1777888800123_");
});

test("the export has every row, and no formula", async () => {
  const file = csvOf(
    ["Name"],
    (after) => page({ after }, 50),
    (row) => [row.name],
  );
  const answer = csvAnswer("rows", file);
  expect(answer.headers.get("cache-control")).toBe("private, no-store");
  expect((await answer.text()).trimEnd().split("\r\n")).toHaveLength(131);
  expect(csvLine(['=HYPERLINK("x")', -5])).toBe(`"'=HYPERLINK(""x"")","-5"\r\n`);
});

test("an export that nobody takes any more stops reading", async () => {
  let read = 0;
  const endless = csvOf(
    ["Name"],
    () => Promise.resolve({ rows: [`row ${++read}`], next: "more" }),
    (row) => [row],
  );
  const reader = csvAnswer("rows", endless).body!.getReader();
  await reader.read();
  await reader.read();
  await reader.cancel();
  const until = read;
  await Bun.sleep(20);
  expect(read).toBe(until);
  expect(read).toBeLessThan(4);
});
