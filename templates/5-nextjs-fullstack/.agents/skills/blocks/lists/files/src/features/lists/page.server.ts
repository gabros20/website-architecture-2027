import { desc, ilike, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { fallback, z } from "../../lib/zod.ts";

/** The part of the address that says where a page starts. Anything strange means the first page. */
export const ListSearch = z.object({
  after: fallback(
    z.optional(z.string().check(z.regex(/^\d{1,13}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/))),
    undefined,
  ),
  q: fallback(z.optional(z.string().check(z.maxLength(100))), undefined),
});
export type ListSearch = z.infer<typeof ListSearch>;

/** For the `where`: what comes after this position. The index ends with the same two columns, in this order. */
export function older(at: PgColumn, id: PgColumn, after?: string): SQL | undefined {
  const [time, last] = after?.split("_") ?? [];
  if (last === undefined) return undefined;
  return sql`(${at}, ${id}) < (${new Date(Number(time)).toISOString()}::timestamptz, ${last}::uuid)`;
}

/** For `orderBy(...newest(…))`. The id is there for rows of the same millisecond. */
export const newest = (at: PgColumn, id: PgColumn) => [desc(at), desc(id)] as const;

/** For the `where`: rows with this text in them. A % that somebody types is a sign like any other. */
export const contains = (column: PgColumn, text?: string) =>
  text === undefined ? undefined : ilike(column, `%${text.replace(/[\\%_]/g, "\\$&")}%`);

/** Ask for `size + 1` rows: one more says that there is another page. `next` starts it, and is null on the last. */
export function pageOf<Row extends { id: string; createdAt: Date }>(rows: Row[], size: number) {
  const last = rows.length > size ? rows[size - 1]! : null;
  return { rows: rows.slice(0, size), next: last && `${last.createdAt.getTime()}_${last.id}` };
}
