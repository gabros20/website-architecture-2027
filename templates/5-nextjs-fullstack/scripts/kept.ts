// What this project keeps about people, and how long. Nobody writes it down: it comes from the tables and from
// server/keep.ts, so it is true after every change. Your privacy notice has to say the same.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, type PgColumn, PgTable } from "drizzle-orm/pg-core";

export interface Kept {
  table: string;
  /** It is deleted together with the account of its person. */
  goes: boolean;
  /** And whoever's it is, after a time: "30 days after ends". */
  until: string[];
  /** Columns that can hold words, such as a name, an address or what somebody wrote. */
  words: string[];
}

/** The login service deletes these itself, a session also with the next login of anybody. */
const BY_LOGIN = ["session", "verification", "rate_limit"];

export async function kept(root: string): Promise<Kept[]> {
  const load = (path: string) => import(join(root, path)) as Promise<Record<string, unknown>>;
  const found = Object.values(await load("src/server/schema.ts")).filter((one) => is(one, PgTable));
  const tables = [...new Set(found)].map((table) => getTableConfig(table));
  const goes = new Set(["user"]);
  // Until nothing new is found: a table can hang on one that hangs on the account.
  for (let before = 0; before !== goes.size;) {
    before = goes.size;
    for (const { name, foreignKeys } of tables)
      if (
        foreignKeys.some(
          (key) => key.onDelete === "cascade" && goes.has(getTableConfig(key.reference().foreignTable).name),
        )
      )
        goes.add(name);
  }
  const keep = existsSync(join(root, "src/server/keep.ts"))
    ? (Object.values(await load("src/server/keep.ts")) as { column: PgColumn; days: number }[])
    : [];
  return tables
    .map(({ name, columns }) => ({
      table: name,
      goes: goes.has(name),
      until: [
        ...(BY_LOGIN.includes(name) ? ["when it is over"] : []),
        ...keep
          .filter(({ column }) => getTableConfig(column.table).name === name)
          .map(({ column, days }) => (days ? `${days} days after ${column.name}` : `when ${column.name} is over`)),
      ],
      words: columns
        .filter((column) => /^(text|jsonb?)$/.test(column.getSQLType()) && !column.name.endsWith("id"))
        .map((column) => column.name),
    }))
    .toSorted((a, b) => a.table.localeCompare(b.table));
}

const line = ({ table, until, words }: Kept) =>
  `  ${table.padEnd(18)} ${until.length ? `${until.join(", ")}  ` : ""}${words.length ? `(${words.join(", ")})` : ""}`.trimEnd();

export async function tellKept(root: string) {
  const all = await kept(root);
  const groups: [string, Kept[]][] = [
    ["Deleted with the account", all.filter(({ goes }) => goes)],
    ["Deleted after a time", all.filter(({ goes, until }) => !goes && until.length)],
    ["Stays until you delete it", all.filter(({ goes, until }) => !goes && !until.length)],
  ];
  for (const [title, list] of groups) if (list.length) console.info(`${title}\n${list.map(line).join("\n")}\n`);
  console.info(
    `Your privacy notice has to say the same. A time comes from a line in server/keep.ts${existsSync(join(root, "src/server/keep.ts")) ? "" : ", which the block jobs brings"}.`,
  );
}
