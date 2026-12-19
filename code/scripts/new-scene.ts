// pnpm scene:new <id> --engine=<name>: a scene folder with the contract stub, scene.json, README and registry entry.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const id = process.argv[2];
const engine = /--engine=([a-z0-9-]+)/.exec(process.argv.join(' '))?.[1] ?? 'ogl';
if (!id || !/^[a-z0-9-]+$/.test(id)) { console.error('usage: pnpm scene:new <id> --engine=<name>'); process.exit(1); }
if (!existsSync(join('engines', engine))) { console.error(`✖ no engine adapter engines/${engine}/ (a new engine needs a decision record)`); process.exit(1); }
const dir = join('scenes', id);
if (existsSync(dir)) { console.error(`✖ ${dir} already exists`); process.exit(1); }
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'scene.json'), JSON.stringify({ engine, assets: {}, poster: 'todo', reducedMotion: 'still', weight: 'heavy' }, null, 2) + '\n');
writeFileSync(join(dir, 'index.js'), `// @ts-check
/** Scene "${id}" on the ${engine} engine. Contract: scenes/contract.d.ts and docs/engine-contract.md. */

/** @type {import('../contract').SceneModule['mount']} */
export async function mount(_host, { canvas, signal, ticker, reducedMotion }) {
  signal.throwIfAborted();
  void canvas; void ticker; void reducedMotion;
  // Load assets, check signal.aborted after every await, draw the first frame before returning.
  return {
    play() {},
    pause() {},
    resize(_w, _h, _dpr) {},
    setReducedMotion(_reduced) {},
    renderStill() {},
    dispose() {},
  };
}
`);
writeFileSync(join(dir, 'README.md'), `# ${id}\n\nIntent: TODO (what the scene is for, in one sentence).\n\n- Engine: ${engine}\n- Reduced motion: still frame\n- Weight after activation: run \`pnpm build && pnpm budget\` and record it here; add a cap to budgets.json.\n`);
const reg = 'scenes/registry.js';
const src = readFileSync(reg, 'utf8');
writeFileSync(reg, src.replace(/(export const scenes = \{\n)/, `$1  '${id}': () => import('./${id}/index.js'),\n`));
console.log(`created ${dir} and registered it in ${reg}. Add a cap for it under "scenes" in budgets.json.`);
