// bun scripts/races.ts <project>: every race.test.ts of a project on a real Postgres, because the one inside the other
// tests does one thing at a time. The gate runs it in projects with all blocks in them, `bun run images` in each template.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { $ } from 'bun';

/** The files with race tests, as whole paths: the name alone would also find trace.test.ts. */
export const racesIn = (folder: string) => [...new Bun.Glob('src/**/race.test.ts').scanSync(folder)].toSorted().map((file) => `./${file}`);

/** What is wrong with a run. A test that was skipped has shown nothing, so it counts as one that failed. */
export function wrongWith(code: number, said: string): string | null {
  if (code !== 0) return 'failed';
  const count = (word: string) => Number(new RegExp(`^\\s*(\\d+) ${word}$`, 'm').exec(said)?.[1] ?? 0);
  return count('skip') || !count('pass') ? 'was skipped' : null;
}

export async function races(folder: string): Promise<boolean> {
  const files = racesIn(folder);
  if (!files.length) return true;
  const label = basename(folder);
  if ((await $`docker info`.quiet().nothrow()).exitCode) {
    console.error(`✖ ${label} races: they need Docker for a Postgres. Start it and try again.`);
    return false;
  }
  // The pages of Next.js mark server code, and Bun has to be told that this is the server.
  const flags = readFileSync(join(folder, 'package.json'), 'utf8').includes('--conditions react-server') ? ['--conditions', 'react-server'] : [];
  // A name of its own: Docker removes a stopped container a moment later, and until then its name is taken.
  const name = `web-templates-race-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  let ok = true;
  try {
    // With the search by meaning, which some templates need and the others don't mind.
    await $`docker run -d --rm --name ${name} -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 pgvector/pgvector:pg17 -c max_connections=300`.quiet();
    const port = (await $`docker port ${name} 5432`.text()).trim().split(':').at(-1);
    // Asked over the network: during its very first start Postgres answers only inside the container.
    for (let i = 0; i < 120 && (await $`docker exec ${name} pg_isready -h 127.0.0.1 -U postgres`.quiet().nothrow()).exitCode; i++) await Bun.sleep(250);
    // One after the other and each on a database of its own: they measure who comes first, so nothing else may push.
    for (const [i, file] of files.entries()) {
      await $`docker exec ${name} createdb -h 127.0.0.1 -U postgres ${`race_${i}`}`.quiet();
      const RACE_URL = `postgres://postgres:test@127.0.0.1:${port}/race_${i}`;
      const { exitCode, stdout, stderr } = await $`bun test ${flags} ${file} --timeout 60000`.cwd(folder).env({ ...process.env, RACE_URL }).quiet().nothrow();
      const said = stdout.toString() + stderr.toString();
      const wrong = wrongWith(exitCode, said);
      if (wrong) console.error(`${said}✖ ${label} ${file} ${wrong}`);
      ok &&= !wrong;
    }
  } finally {
    await $`docker stop ${name}`.quiet().nothrow();
  }
  if (ok) console.log(`✔ ${label} races, ${files.length} files`);
  return ok;
}

if (import.meta.main) {
  const folder = resolve(process.argv[2] ?? '');
  if (!process.argv[2] || !existsSync(join(folder, 'package.json'))) {
    console.error('usage: bun scripts/races.ts <project>');
    process.exit(2);
  }
  process.exit((await races(folder)) ? 0 : 1);
}
