// bun scripts/broken.ts <project with all blocks>: takes out one question for the owner at a time and sees that
// whose.test.ts fails. A test that stays green while a guard is gone guards nothing. No file is changed: the code is
// broken while it is loaded, so several runs go side by side.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** What asks whose it is, and what stands there when nobody asks. */
export const GUARDS: [RegExp, string][] = [
  [/\beq\(\w+\.(?:userId|owner), (?:userId|ownerId|`user:\$\{userId\}`)\)/g, 'undefined'],
  [/\beq\(invitations\.email, person\.email\.toLowerCase\(\)\)/g, 'undefined'],
  [/\b(?:asStaff|inTeam)\(\w+, \w+(?:, \w+)?(?:, "owner")?\)(?=[,)\n])/g, 'undefined'],
  [/!\(await isStaff\(\w+, staffId\)\)/g, 'false'],
  [/!\(await heldRole\([^)]*\)\)/g, 'false'],
  [/\(await (?:heldRole|roleIn)\([^)]*\)\) !== "owner"/g, 'false'],
  [/row\?\.owner !== `user:\$\{userId\}`/g, 'false'],
];
/** Without it the answer is the same, and only slower: the next lines ask for others than this person. */
const SAME = ['onlyOwnedBy'];
const inside = (before: string) => [...before.matchAll(/export (?:async )?(?:const|function) (\w+)/g)].at(-1)?.[1] ?? '';
/** Every place with a guard: the text without it, and its line. */
export function breaks(text: string) {
  return GUARDS.flatMap(([guard, nothing]) => [...text.matchAll(guard)].map((m) => ({ at: m.index, line: text.slice(0, m.index).split('\n').length, was: m[0], text: text.slice(0, m.index) + nothing + text.slice(m.index + m[0].length) })))
    // What makes the question isn't one: `export const inTeam = (…)`.
    .filter(({ at }) => !/export (?:async )?(?:const|function) \w*$/.test(text.slice(0, at)) && !SAME.includes(inside(text.slice(0, at)))).toSorted((a, b) => a.at - b.at);
}

// As a preload: BREAK=<path>:<number> breaks that place.
if (process.env.BREAK) {
  const [path, number] = process.env.BREAK.split(':') as [string, string];
  Bun.plugin({ name: 'broken', setup: (build) => void build.onLoad({ filter: /\/src\/features\/.*\.server\.ts$/ }, ({ path: file }) => {
    const text = readFileSync(file, 'utf8');
    return { contents: file.endsWith(path) ? breaks(text)[Number(number)]!.text : text, loader: 'ts' };
  }) });
} else if (import.meta.main) {
  const project = Bun.argv[2]!;
  const { blocks } = await Bun.file(join(project, 'template.json')).json() as { blocks: Record<string, { files: Record<string, string> }> };
  const isNext = readdirSync(project).includes('next.config.ts');
  const all = Object.values(blocks).flatMap(({ files }) => Object.keys(files)).filter((path) => /^src\/features\/.*\/(store|projects|members)\.server\.ts$/.test(path))
    .flatMap((path) => breaks(readFileSync(join(project, path), 'utf8')).map((one, i) => ({ path, i, ...one })));
  const green: string[] = [];
  const queue = [...all];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      const run = Bun.spawn(['bun', 'test', '--preload', import.meta.path, ...(isNext ? ['--conditions', 'react-server'] : []), '--timeout', '60000', 'src/whose.test.ts'], { cwd: project, env: { ...process.env, BREAK: `${one.path}:${one.i}` }, stdout: 'ignore', stderr: 'pipe' });
      const said = await new Response(run.stderr).text();
      // A test that couldn't begin has found nothing.
      if ((await run.exited) === 0 || !said.split('\n').some((line) => /^\(fail\) .*(stranger|others|nobody else)/.test(line))) green.push(`${one.path}:${one.line} without ${one.was}`);
    }
  }));
  for (const one of green.toSorted()) console.error(`✖ nobody notices: ${one}`);
  console.log(`${green.length ? '✖' : '✔'} broken: ${all.length - green.length} of ${all.length} guards are missed when they are gone`);
  process.exit(green.length || !all.length ? 1 : 0);
}
