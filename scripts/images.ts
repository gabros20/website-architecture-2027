// bun run images [template …]: builds the container image of each template that has one, one after the other.
// The gate has no Docker, so run this before a release and after a change in shared/deploy, a Dockerfile or a lockfile.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import catalog from "../templates.json" with { type: "json" };

const wanted = process.argv.slice(2);
const root = join(import.meta.dirname, "..");
let failed = false;
for (const { id } of catalog.templates) {
  const folder = join(root, "templates", id);
  if (!existsSync(join(folder, "deploy/Dockerfile")) || (wanted.length && !wanted.includes(id))) continue;
  const tag = `web-templates-check-${id}`;
  const start = performance.now();
  const build = await $`docker build --file deploy/Dockerfile --tag ${tag} .`.cwd(folder).quiet().nothrow();
  const time = `${((performance.now() - start) / 1000).toFixed(0)}s`;
  if (build.exitCode === 0) console.log(`✔ ${id} ${time}`);
  else console.error(`${build.stderr.toString()}✖ ${id} ${time}`);
  failed ||= build.exitCode !== 0;
  await $`docker image rm ${tag}`.quiet().nothrow();
}
if (failed) process.exit(1);
