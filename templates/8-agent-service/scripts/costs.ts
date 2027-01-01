// bun run costs [--days 7] [--by day,agent]: what was spent, sorted by day, agent, caller, group, model or task. It reads
// the books, which also know what a task cost that was deleted long ago.
import { gte, sql, type SQL } from "drizzle-orm";
import { parseArgs } from "node:util";
import { DOLLAR } from "../src/features/usage/cost.ts";
import { usage } from "../src/features/usage/tables.server.ts";
import { getDb } from "../src/server/db.server.ts";

const label = (name: string) => sql<string>`coalesce(${usage.labels}->>${sql.raw(`'${name}'`)}, '')`;
const ways: Record<string, SQL<string>> = {
  day: sql<string>`to_char(${usage.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
  agent: label("agent"),
  caller: label("caller"),
  group: label("group"),
  model: sql<string>`${usage.model}`,
  for: sql<string>`coalesce(${usage.task}, 'answers')`,
};
const { values } = parseArgs({
  options: { days: { type: "string", default: "7" }, by: { type: "string", default: "day,agent" } },
});
const days = Number(values.days);
const by = values.by.split(",");
if (!(days > 0) || by.some((way) => !Object.hasOwn(ways, way))) {
  console.error(`bun run costs [--days 7] [--by ${Object.keys(ways).join(",")}]`);
  process.exit(2);
}
const sum = (part: SQL) => sql<number>`coalesce(sum(${part}), 0)`.mapWith(Number);
const read = sql`${usage.fresh} + ${usage.cached} + ${usage.written}`;
const columns = Object.fromEntries(by.map((way) => [way, ways[way]!]));
const db = await getDb();
const rows = await db
  .select({
    ...columns,
    calls: sql<number>`count(*)`.mapWith(Number),
    failed: sql<number>`count(*) filter (where ${usage.failed})`.mapWith(Number),
    read: sum(read),
    cached: sum(sql`${usage.cached}`),
    wrote: sum(sql`${usage.output}`),
    guessed: sum(sql`${usage.guessed}`),
    cost: sum(sql`${usage.cost}`),
  })
  .from(usage)
  .where(gte(usage.createdAt, sql`now() - interval '1 day' * ${days}`))
  .groupBy(...by.map((_, i) => sql.raw(String(i + 1))))
  .orderBy(...by.map((_, i) => sql.raw(String(i + 1))));
console.table(
  rows.map(({ cost, guessed, read: all, cached, ...row }) => ({
    ...row,
    read: all,
    "from cache": all ? `${Math.round((100 * cached) / all)}%` : "",
    dollars: (cost / DOLLAR).toFixed(4),
    // The part of it that no provider confirmed, because the call broke off.
    guessed: guessed ? (guessed / DOLLAR).toFixed(4) : "",
  })),
);
console.log(`$${(rows.reduce((all, row) => all + row.cost, 0) / DOLLAR).toFixed(2)} in ${days} days`);
process.exit(0);
