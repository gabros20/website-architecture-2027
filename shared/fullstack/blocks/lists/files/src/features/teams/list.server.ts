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
