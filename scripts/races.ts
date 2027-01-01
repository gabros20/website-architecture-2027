// bun scripts/races.ts <project>: every race.test.ts of a project on a real Postgres, because the one inside the other
// tests does one thing at a time. The gate runs it in projects with all blocks in them, `bun run images` in each template.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { $ } from 'bun';
import { hasDocker, postgres } from './postgres.ts';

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
  if (!(await hasDocker())) {
    console.error(`✖ ${label} races: they need Docker for a Postgres. Start it and try again.`);
    return false;
  }
  // The pages of Next.js mark server code, and Bun has to be told that this is the server.
  const flags = readFileSync(join(folder, 'package.json'), 'utf8').includes('--conditions react-server') ? ['--conditions', 'react-server'] : [];
  let ok = true;
  {
    await using server = await postgres();
    // One after the other and each on a database of its own: they measure who comes first, so nothing else may push.
    for (const [i, file] of files.entries()) {
      const RACE_URL = await server.database(`race_${i}`);
      const { exitCode, stdout, stderr } = await $`bun test ${flags} ${file} --timeout 60000`.cwd(folder).env({ ...process.env, RACE_URL }).quiet().nothrow();
      const said = stdout.toString() + stderr.toString();
      const wrong = wrongWith(exitCode, said);
      if (wrong) console.error(`${said}✖ ${label} ${file} ${wrong}`);
      ok &&= !wrong;
    }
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
