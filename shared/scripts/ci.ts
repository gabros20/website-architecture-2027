// bun run ci: every check, as fast as the slowest one. bun run check: only the first stage, for after each edit.
// Stages come from package.json → config.ci. Scripts inside a stage run at the same time; a stage starts only
// when the one before it passed. A passing step prints one line, a failing step prints its whole output.
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const { config } = (await Bun.file(join(root, "package.json")).json()) as { config: { ci: string[][] } };
const only = process.argv.includes("--check");
const stages = only ? config.ci.slice(0, 1) : config.ci;

async function step(script: string): Promise<boolean> {
  const start = performance.now();
  const p = Bun.spawn([process.execPath, "run", script], {
    cwd: root,
    env: { ...process.env, CI: "1", FORCE_COLOR: "0" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  const time = `${((performance.now() - start) / 1000).toFixed(1)}s`;
  if (code === 0) console.log(`✔ ${script.padEnd(12)} ${time}`);
  else console.error(`${out}${err}✖ ${script} failed after ${time}. Run it alone: bun run ${script}`);
  return code === 0;
}

const start = performance.now();
for (const stage of stages) {
  const results = await Promise.all(stage.map(step));
  if (results.includes(false)) process.exit(1);
}
console.log(`✔ ${only ? "check" : "ci"} in ${((performance.now() - start) / 1000).toFixed(1)}s`);
