// bun scripts/updates.ts <template folder>…: brings a database of the last release up to date, with rows in every table,
// and compares it with an empty one that got today's migrations. So a migration that was released can't change in
// silence, and a new one has to cope with rows. With --blocks it does the same for a project with every block in it, which
// was made at the last release. The gate runs both. Needs Docker.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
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

/** Two rows for every table. Row 1 points to row 1 everywhere, because an id of the same type is the same one.
 * `at` is the place of the column, so what starts comes before what ends. */
const value = (type: string, i: number, at = 0) =>
  type === 'uuid' ? `'00000000-0000-4000-8000-00000000000${i}'`
  : type.startsWith('timestamp') ? `now() - interval '${i} day' + interval '${at} minute'`
  : type === 'date' ? `current_date - ${i}`
  : type === 'boolean' ? 'false'
  : type.startsWith('json') ? `'[]'`
  : type === 'bytea' ? `'\\x0${i}'`
  : type === 'ARRAY' ? `'{}'`
  : /int|numeric|double|real/.test(type) ? `${i}`
  : `'x${i}'`;

async function fill(sql: SQL) {
  const columns = (await sql.unsafe(`select table_name, column_name, data_type, udt_name from information_schema.columns
    where table_schema = 'public' and is_nullable = 'NO' and column_default is null and is_identity = 'NO' and is_generated = 'NEVER' order by ordinal_position`)) as { table_name: string; column_name: string; data_type: string; udt_name: string }[];
  const tables = (await sql.unsafe(`select tablename from pg_tables where schemaname = 'public'`)) as { tablename: string }[];
  const empty: string[] = [];
  for (const { tablename } of tables)
    for (const i of [1, 2]) {
      const its = columns.filter((c) => c.table_name === tablename);
      const into = its.length ? `(${its.map((c) => `"${c.column_name}"`).join(', ')}) values (${its.map((c) => (c.data_type === 'USER-DEFINED' ? `(enum_range(null::"${c.udt_name}"))[1]` : value(c.data_type, i, its.indexOf(c)))).join(', ')})` : 'default values';
      await sql.begin(async (tx) => {
        // A table can point to one that gets its rows later. All of them are there when this ends.
        await tx.unsafe('set local session_replication_role = replica');
        await tx.unsafe(`insert into "${tablename}" ${into}`);
      }).catch((error: Error) => void (i === 1 && empty.push(`${tablename}: ${error.message}`)));
    }
  return { tables: tables.length, empty };
}

/** The files of a folder as they were at a commit or a tag. */
async function takeOut(ref: string, from: string, to: string) {
  for (const file of (await $`git ls-tree -r --name-only ${ref} ${from}`.cwd(root).text()).split('\n').filter(Boolean)) {
    const path = join(to, file.slice(from.length));
    await mkdir(dirname(path), { recursive: true });
    await Bun.write(path, await $`git show ${`${ref}:${file}`}`.cwd(root).quiet().arrayBuffer());
  }
}

/** One database goes from the `before` migrations, with rows in it, to those in `after`. Another one is made with `fresh`.
 * Says what is different. */
async function differences(project: string, { before, after, fresh }: { before: string; after: string; fresh: string }) {
  const name = `web-templates-update-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  try {
    await $`docker run -d --rm --name ${name} -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 pgvector/pgvector:pg17`.quiet();
    const port = (await $`docker port ${name} 5432`.text()).trim().split(':').at(-1);
    for (let i = 0; i < 120 && (await $`docker exec ${name} pg_isready -h 127.0.0.1 -U postgres`.quiet().nothrow()).exitCode; i++) await Bun.sleep(250);
    const { bringUp } = (await import(join(project, 'scripts/migrate.ts'))) as { bringUp: (url: string, folder: string) => Promise<unknown> };
    const url = (database: string) => `postgres://postgres:test@127.0.0.1:${port}/${database}`;
    for (const database of ['old', 'new']) await $`docker exec ${name} createdb -h 127.0.0.1 -U postgres ${database}`.quiet();
    await bringUp(url('old'), before);
    const old = new SQL(url('old'), { max: 1 }), made = new SQL(url('new'), { max: 1 });
    const { tables, empty } = await fill(old);
    await bringUp(url('old'), after);
    await bringUp(url('new'), fresh);
    const [is, should] = await Promise.all([old, made].map(async (sql) => ((await sql.unsafe(SHAPE)) as { it: string }[]).map(({ it }) => it)));
    await Promise.all([old.close(), made.close()]);
    return { tables, wrong: [...is!.filter((it) => !should!.includes(it)).map((it) => `only after an update: ${it}`), ...should!.filter((it) => !is!.includes(it)).map((it) => `missing after an update: ${it}`), ...empty.map((it) => `no row in ${it}`)] };
  } finally {
    await $`docker stop ${name}`.quiet().nothrow();
  }
}

/** Runs the work in a folder of its own and says how it went. Without Docker there is no answer, and that is a no. */
async function tell(label: string, work: (at: string) => Promise<{ tables: number; wrong: string[] }>): Promise<boolean> {
  if ((await $`docker info`.quiet().nothrow()).exitCode) {
    console.error(`✖ ${label}: it needs Docker for a Postgres. Start it and try again.`);
    return false;
  }
  const at = await mkdtemp(join(tmpdir(), 'web-templates-update-'));
  try {
    const { tables, wrong } = await work(at);
    for (const line of wrong) console.error(`  ${line}`);
    console.log(`${wrong.length ? '✖' : '✔'} ${label}, ${tables} tables with rows`);
    return !wrong.length;
  } catch (error) {
    console.error(error);
    console.error(`✖ ${label}`);
    return false;
  } finally {
    await rm(at, { recursive: true, force: true });
  }
}

const lastRelease = async (id: string) => (await $`git tag --list ${`${id}@*`} --sort=-version:refname`.cwd(root).text()).split('\n')[0];

/** A template alone: a migration that was released stays as it is, and a new one comes after it. */
export async function updates(folder: string): Promise<boolean> {
  const id = basename(folder);
  if (!existsSync(join(folder, 'drizzle')) || !existsSync(join(folder, 'scripts/migrate.ts'))) return true;
  const ref = await lastRelease(id);
  if (!ref) return true;
  return tell(`${id} update from ${ref}`, async (at) => {
    await takeOut(ref, `templates/${id}/drizzle/`, at);
    return differences(folder, { before: at, after: join(folder, 'drizzle'), fresh: join(folder, 'drizzle') });
  });
}

/** What a server can be asked to do later. */
async function jobsOf(project: string): Promise<string[]> {
  const code = `import * as all from ${JSON.stringify(join(project, 'src/server/jobs.ts'))}; console.log("JOBS " + JSON.stringify(Object.keys(all)))`;
  const said = await $`bun --conditions react-server -e ${code}`.cwd(project).quiet().text();
  return JSON.parse(said.split('JOBS ').at(-1)!) as string[];
}

/** A project with every block, from an older commit, that gets today's files. Its owner runs `bun run db:generate`, as
 * for a change of their own. Nothing may be asked then, rows have to survive, and jobs that were planned still run. */
export async function updatesWithBlocks(project: string, from?: string): Promise<boolean> {
  const { template: id } = (await Bun.file(join(project, 'template.json')).json()) as { template: string };
  if (!existsSync(join(root, 'templates', id))) throw new Error(`${project}/template.json names no template: ${id}`);
  const ref = from ?? (await lastRelease(id));
  if (!ref) return true;
  if ((await $`git cat-file -e ${`${ref}:shared/fullstack/blocks`}`.cwd(root).quiet().nothrow()).exitCode) {
    console.log(`✔ ${id} with blocks: ${ref} had none in this form, so there is no old copy to update`);
    return true;
  }
  return tell(`${id} with every block, update from ${ref}`, async (at) => {
    const [then, old, now] = ['then', 'old', 'now'].map((name) => join(at, name));
    await $`git worktree add --detach --quiet ${then!} ${ref}`.cwd(root);
    try {
      await symlink(join(root, 'node_modules'), join(then!, 'node_modules'));
      await $`bun scripts/new.ts ${id} ${old!} --blank`.cwd(then!).quiet();
      await $`cp -cR ${join(project, 'node_modules')} ${old!}/`.quiet();
      await $`bun scripts/add.ts --all`.cwd(old!).quiet();
    } finally {
      await $`git worktree remove --force ${then!}`.cwd(root).quiet().nothrow();
    }
    // Today's files with the migrations of before.
    await mkdir(now!);
    for (const one of ['src', 'scripts', 'node_modules', 'package.json', 'tsconfig.json', 'drizzle.config.ts']) await $`cp -cR ${join(project, one)} ${now!}/`.quiet();
    await $`cp -cR ${join(old!, 'drizzle')} ${now!}/`.quiet();
    // It asks when it can't know whether something was renamed. Nobody answers here, and somebody would have to there.
    const made = await $`bunx drizzle-kit generate --name=update < /dev/null`.cwd(now!).quiet().nothrow();
    const said = made.stdout.toString() + made.stderr.toString();
    if (made.exitCode || /\?\s*$|Interactive prompts/.test(said.trim())) return { tables: 0, wrong: [`bun run db:generate asks whether something was renamed, or fails: ${said.split('\n').filter((line) => /error|prompt|\?/i.test(line)).slice(0, 3).join(' ').slice(0, 400)}`] };
    const [had, has] = await Promise.all([old!, project].map(jobsOf));
    const { tables, wrong } = await differences(project, { before: join(old!, 'drizzle'), after: join(now!, 'drizzle'), fresh: join(project, 'drizzle') });
    return { tables, wrong: [...wrong, ...had!.filter((kind) => !has!.includes(kind)).map((kind) => `a job that was planned has nobody to do it: ${kind}`)] };
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const from = args.find((a) => a.startsWith('--from='))?.slice(7);
  const folders = args.filter((a) => !a.startsWith('--')).map((one) => resolve(one));
  if (!folders.length) {
    console.error('usage: bun scripts/updates.ts <template folder>…   bun scripts/updates.ts --blocks [--from=<commit>] <project with every block>');
    process.exit(2);
  }
  const done = await Promise.all(folders.map((one) => (args.includes('--blocks') ? updatesWithBlocks(one, from) : updates(one))));
  process.exit(done.every(Boolean) ? 0 : 1);
}
