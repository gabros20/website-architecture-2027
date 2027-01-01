// bun scripts/updates.ts <template folder>…: brings a database of the last release up to date, with rows in every table,
// and compares it with an empty one that got today's migrations. So a migration that was released can't change in
// silence, and a new one has to cope with rows. The gate runs it. Needs Docker.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { $, SQL } from 'bun';
import { root } from './lib.ts';

/** What a table is made of, in an order that doesn't depend on how it came about. */
const SHAPE = `
  select 'column ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') || ' ' || coalesce(datetime_precision::text, '') as it
    from information_schema.columns where table_schema = 'public'
  union all select 'index ' || indexdef from pg_indexes where schemaname = 'public'
  union all select 'rule ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
  order by 1`;

/** Two rows for every table. Row 1 points to row 1 everywhere, because an id of the same type is the same one. */
const value = (type: string, i: number) =>
  type === 'uuid' ? `'00000000-0000-4000-8000-00000000000${i}'`
  : type.startsWith('timestamp') ? `now() - interval '${i} day'`
  : type === 'date' ? `current_date - ${i}`
  : type === 'boolean' ? 'false'
  : type.startsWith('json') ? `'[]'`
  : type === 'bytea' ? `'\\x0${i}'`
  : type === 'ARRAY' ? `'{}'`
  : /int|numeric|double|real/.test(type) ? `${i}`
  : `'x${i}'`;

async function fill(sql: SQL) {
  const columns = (await sql.unsafe(`select table_name, column_name, data_type, udt_name from information_schema.columns
    where table_schema = 'public' and is_nullable = 'NO' and column_default is null and is_identity = 'NO' and is_generated = 'NEVER'`)) as { table_name: string; column_name: string; data_type: string; udt_name: string }[];
  const tables = (await sql.unsafe(`select tablename from pg_tables where schemaname = 'public'`)) as { tablename: string }[];
  const empty: string[] = [];
  for (const { tablename } of tables)
    for (const i of [1, 2]) {
      const its = columns.filter((c) => c.table_name === tablename);
      const into = its.length ? `(${its.map((c) => `"${c.column_name}"`).join(', ')}) values (${its.map((c) => (c.data_type === 'USER-DEFINED' ? `(enum_range(null::"${c.udt_name}"))[1]` : value(c.data_type, i))).join(', ')})` : 'default values';
      await sql.begin(async (tx) => {
        // A table can point to one that gets its rows later. All of them are there when this ends.
        await tx.unsafe('set local session_replication_role = replica');
        await tx.unsafe(`insert into "${tablename}" ${into}`);
      }).catch((error: Error) => void (i === 1 && empty.push(`${tablename}: ${error.message}`)));
    }
  return { tables: tables.length, empty };
}

export async function updates(folder: string): Promise<boolean> {
  const id = basename(folder);
  if (!existsSync(join(folder, 'drizzle')) || !existsSync(join(folder, 'scripts/migrate.ts'))) return true;
  const [tag] = (await $`git tag --list ${`${id}@*`} --sort=-version:refname`.cwd(root).text()).split('\n');
  if (!tag) return true;
  if ((await $`docker info`.quiet().nothrow()).exitCode) {
    console.error(`✖ ${id} update: it needs Docker for a Postgres. Start it and try again.`);
    return false;
  }
  const at = await mkdtemp(join(tmpdir(), 'web-templates-update-'));
  const name = `web-templates-update-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  try {
    const before = `templates/${id}/drizzle/`;
    for (const file of (await $`git ls-tree -r --name-only ${tag} ${before}`.cwd(root).text()).split('\n').filter(Boolean)) {
      const to = join(at, file.slice(before.length));
      await mkdir(dirname(to), { recursive: true });
      await Bun.write(to, await $`git show ${`${tag}:${file}`}`.cwd(root).quiet().arrayBuffer());
    }
    await $`docker run -d --rm --name ${name} -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 pgvector/pgvector:pg17`.quiet();
    const port = (await $`docker port ${name} 5432`.text()).trim().split(':').at(-1);
    for (let i = 0; i < 120 && (await $`docker exec ${name} pg_isready -h 127.0.0.1 -U postgres`.quiet().nothrow()).exitCode; i++) await Bun.sleep(250);
    const { bringUp } = (await import(join(folder, 'scripts/migrate.ts'))) as { bringUp: (url: string, folder: string) => Promise<unknown> };
    const url = (database: string) => `postgres://postgres:test@127.0.0.1:${port}/${database}`;
    for (const database of ['old', 'new']) await $`docker exec ${name} createdb -h 127.0.0.1 -U postgres ${database}`.quiet();
    await bringUp(url('old'), at);
    const old = new SQL(url('old'), { max: 1 }), fresh = new SQL(url('new'), { max: 1 });
    const { tables, empty } = await fill(old);
    await bringUp(url('old'), join(folder, 'drizzle'));
    await bringUp(url('new'), join(folder, 'drizzle'));
    const [is, should] = await Promise.all([old, fresh].map(async (sql) => ((await sql.unsafe(SHAPE)) as { it: string }[]).map(({ it }) => it)));
    await Promise.all([old.close(), fresh.close()]);
    const wrong = [...is!.filter((it) => !should!.includes(it)).map((it) => `only after an update: ${it}`), ...should!.filter((it) => !is!.includes(it)).map((it) => `missing after an update: ${it}`), ...empty.map((it) => `no row in ${it}`)];
    for (const line of wrong) console.error(`  ${line}`);
    console.log(`${wrong.length ? '✖' : '✔'} ${id} update from ${tag}, ${tables} tables with rows`);
    return !wrong.length;
  } catch (error) {
    console.error(error);
    console.error(`✖ ${id} update from ${tag}`);
    return false;
  } finally {
    await $`docker stop ${name}`.quiet().nothrow();
    await rm(at, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const folders = process.argv.slice(2).map((one) => resolve(one));
  if (!folders.length) {
    console.error('usage: bun scripts/updates.ts <template folder>…');
    process.exit(2);
  }
  const done = await Promise.all(folders.map(updates));
  process.exit(done.every(Boolean) ? 0 : 1);
}
