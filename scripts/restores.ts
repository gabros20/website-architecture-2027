// bun scripts/restores.ts <project>: takes a backup with the project's own compose file, damages it, puts it back, and
// tries what the app must not be able to do to its database. No image of the project is built: its migrations go in as
// they are. Needs Docker.
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { $ } from 'bun';

/** What somebody with a hole in the app would try. All of it has to fail. */
const FORBIDDEN = [
  'drop table made_up_rows',
  'alter table made_up_rows drop column name',
  'truncate made_up_rows',
  'create table mine (id int)',
  'create temp table mine (id int)',
  'create schema mine',
  "create function mine() returns int language sql as 'select 1'",
  'create trigger mine before insert on made_up_rows execute function suppress_redundant_updates_trigger()',
  "copy made_up_rows to program 'id'",
  'set role owner',
  'select * from drizzle.__drizzle_migrations',
];

export async function restores(folder: string): Promise<boolean> {
  const label = basename(folder);
  const file = join(folder, 'deploy/compose.yml');
  if (!existsSync(join(folder, 'deploy/database.yml'))) return true;
  if ((await $`docker info`.quiet().nothrow()).exitCode) {
    console.error(`✖ ${label} backup: it needs Docker. Start it and try again.`);
    return false;
  }
  const at = await mkdtemp(join(tmpdir(), 'web-templates-restore-'));
  // Every setting that the file insists on, by its own words. Nothing of it is a real one.
  const texts = await Promise.all([file, join(folder, 'deploy/database.yml')].map((one) => Bun.file(one).text()));
  const needed = texts.flatMap((text) => [...text.matchAll(/\$\{(\w+):\?/g)].map((found) => [found[1]!, `made-up-${found[1]!.toLowerCase()}`]));
  const env = { ...process.env, ...Object.fromEntries(needed) } as Record<string, string>;
  await Bun.write(join(at, 'quick.yml'), 'services:\n  migrate: { build: !reset null, image: "postgres:17-alpine", command: !override ["true"] }\n');
  // Its own .env would bring real settings in here.
  await Bun.write(join(at, 'none.env'), '');
  const compose = ['compose', '--env-file', join(at, 'none.env'), '-f', file, '-f', join(at, 'quick.yml'), '-p', `restore-${process.pid}`];
  const wrong: string[] = [];
  const expect = (what: string, is: boolean, said = '') => is || wrong.push(`${what}${said ? `: ${said.trim().split('\n')[0]}` : ''}`);
  const run = async (command: string[], input = '') => {
    const { exitCode, stdout, stderr } = await $`docker ${compose} exec -T ${command} < ${Buffer.from(input)}`.env(env).quiet().nothrow();
    return { ok: exitCode === 0, said: stdout.toString().trim() || stderr.toString() };
  };
  const owner = (sql: string) => run(['backup', 'psql', '-d', 'app', '-qAt1v', 'ON_ERROR_STOP=1'], sql);
  const app = (sql: string, database = 'app') => run(['-e', 'PGUSER=app', '-e', `PGPASSWORD=${env.POSTGRES_PASSWORD}`, 'backup', 'psql', '-d', database, '-qAt1v', 'ON_ERROR_STOP=1'], sql);
  const backup = (...words: string[]) => run(['backup', 'backup', ...words]);

  try {
    const up = await $`docker ${compose} up -d --wait db`.env(env).quiet().nothrow();
    if (up.exitCode) throw new Error(up.stderr.toString());
    await $`docker ${compose} up -d backup`.env(env).quiet();
    const migrations = readdirSync(join(folder, 'drizzle')).filter((name) => name.endsWith('.sql')).toSorted();
    const all = await Promise.all(migrations.map((name) => Bun.file(join(folder, 'drizzle', name)).text()));
    const made = await owner(`${all.join('\n')}\ncreate schema drizzle; create table drizzle.__drizzle_migrations (id int);\ncreate table made_up_rows (id serial primary key, name text);`);
    if (!made.ok) throw new Error(`The owner can't migrate: ${made.said}`);
    const hasJobs = (await owner("select to_regclass('jobs') is not null")).said === 't';

    expect('the app writes rows', (await app("insert into made_up_rows (name) values ('Ada')")).ok);
    for (const sql of FORBIDDEN) expect(`the app must not: ${sql}`, !(await app(sql)).ok);
    expect('the app stays in its own database', !(await app('select 1', 'tryout')).ok);
    if (hasJobs) await app("insert into jobs (kind, data, until, due) select kind, '{}', now() + interval '9 days', now() + days * interval '1 day' from (values ('was', 0), ('will', 5)) as one (kind, days)");

    const now = await backup('now');
    if (!now.ok) throw new Error(`No backup: ${now.said}`);
    const [dump] = (await run(['backup', 'sh', '-c', 'ls /backups/*.dump'])).said.split('\n');
    // A server that starts again in the evening must not put a new backup in the place of today's good one.
    const written = () => run(['backup', 'stat', '-c', '%Y %s', dump!]);
    const before = (await written()).said;
    await Bun.sleep(1100);
    await $`docker ${compose} restart --timeout 1 backup`.env(env).quiet().nothrow();
    await Bun.sleep(4000);
    expect('a restart leaves the backup of today alone', (await written()).said === before);
    await owner("delete from made_up_rows; create table newer (id int primary key); alter table made_up_rows add column more text");

    await run(['backup', 'sh', '-c', `head -c $(($(stat -c %s ${dump}) / 2)) ${dump} > /backups/half`]);
    for (const word of ['try', 'restore']) expect(`half a backup is refused by "${word}"`, !(await backup(word, '/backups/half')).ok);
    expect('and what was there stays', (await app('select count(*) from newer')).said === '0');

    const back = await backup('restore', dump!);
    expect('the backup comes back', back.ok, back.said);
    expect('with its rows', (await app('select name from made_up_rows')).said === 'Ada');
    expect('without what came later', (await app("select to_regclass('newer') is null")).said === 't');
    expect('the app writes on', (await app("insert into made_up_rows (name) values ('Ben')")).ok);
    expect('and still owns nothing', !(await app('drop table made_up_rows')).ok);
    await owner('create table later (id int)');
    expect('new tables are open to the app', (await app('insert into later values (1)')).ok);
    if (hasJobs) {
      const { said } = await app("select string_agg(kind || ':' || (run_at is null), ',' order by kind) from jobs");
      expect('a job from the backup that may be done already waits for a person', said === 'was:true,will:false', said);
    }
    expect('and the next backup works', (await backup('now')).ok);
  } catch (error) {
    wrong.push(String(error));
  } finally {
    await $`docker ${compose} down --volumes`.env(env).quiet().nothrow();
    await rm(at, { recursive: true });
  }
  for (const one of wrong) console.error(`✖ ${label} backup: ${one}`);
  if (!wrong.length) console.log(`✔ ${label} backup: it came back, and the app can't touch its tables`);
  return !wrong.length;
}

if (import.meta.main) {
  const folder = resolve(process.argv[2] ?? '');
  if (!process.argv[2] || !existsSync(join(folder, 'deploy/database.yml'))) {
    console.error('usage: bun scripts/restores.ts <project with deploy/database.yml>');
    process.exit(2);
  }
  process.exit((await restores(folder)) ? 0 : 1);
}
