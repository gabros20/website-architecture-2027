// bun run images [template …]: builds the container image of each template that has one, one after the other.
// Tests that need many things at the same moment (race.test.ts) run here too, on a real Postgres: the one inside the
// other tests does one thing at a time. The gate runs them too, but it builds no images: run this before a release and
// after a change in shared/deploy, a Dockerfile or a lockfile.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { $ } from "bun";
import catalog from "../templates.json" with { type: "json" };
import { startsAgain } from "./hang.ts";
import { races } from "./races.ts";

const wanted = process.argv.slice(2);
const unknown = wanted.filter((one) => !catalog.templates.some(({ id }) => id === one));
// Otherwise a wrong name would check nothing and look like a success.
if (unknown.length) {
  console.error(`✖ no template ${unknown.join(", ")}. There are: ${catalog.templates.map(({ id }) => id).join(", ")}`);
  process.exit(2);
}
const root = join(import.meta.dirname, "..");
// The race tests run on this machine, against a Postgres in a container.
const bare = catalog.templates
  .filter(({ id }) => !wanted.length || wanted.includes(id))
  .map(({ id }) => id)
  .filter((id) => [...new Bun.Glob("src/**/*{race,docker}.test.ts").scanSync(join(root, "templates", id))].length && !existsSync(join(root, "templates", id, "node_modules")));
if (bare.length) {
  console.error(`✖ install first, for the race tests: ${bare.join(", ")}`);
  process.exit(2);
}
let failed = false;
for (const { id } of catalog.templates) {
  const folder = join(root, "templates", id);
  // At the root where a host looks for it by itself.
  const file = ["deploy/Dockerfile", "Dockerfile"].find((one) => existsSync(join(folder, one)));
  if (!file || (wanted.length && !wanted.includes(id))) continue;
  const tag = `web-templates-check-${id}`;
  const start = performance.now();
  const build = await $`docker build --file ${file} --tag ${tag} .`.cwd(folder).quiet().nothrow();
  const time = `${((performance.now() - start) / 1000).toFixed(0)}s`;
  if (build.exitCode === 0) console.log(`✔ ${id} ${time}`);
  else console.error(`${build.stderr.toString()}✖ ${id} ${time}`);
  failed ||= build.exitCode !== 0;
  if (build.exitCode === 0 && (await Bun.file(join(folder, file)).text()).includes("healthy.mjs")) failed = !(await startsAgain(id, tag, folder, file)) || failed;
  await $`docker image rm ${tag}`.quiet().nothrow();
}

for (const { id } of catalog.templates) {
  const folder = join(root, "templates", id);
  if (wanted.length && !wanted.includes(id)) continue;
  failed = !(await races(folder)) || failed;
}

// Sandboxes, with the ordinary runtime of Docker: gVisor can't be installed on every machine that tests. What holds
// here, holds there too: no network, no rights, limits. The kernel of its own is not tested. The image is the one with a
// screen, which has everything of the smaller ones in it.
for (const { id } of catalog.templates) {
  const folder = join(root, "templates", id, "deploy/sandbox");
  if (!existsSync(folder) || (wanted.length && !wanted.includes(id))) continue;
  const [name, box, key] = [`web-templates-runner-${process.pid}`, `web-templates-box-${process.pid}`, crypto.randomUUID().repeat(2)];
  try {
    await $`docker build --target desk --tag ${box} . && docker build --target runner --tag ${name} .`.cwd(folder).quiet();
    await $`docker run -d --name ${name} -p 127.0.0.1::8080 -v /var/run/docker.sock:/var/run/docker.sock --tmpfs /state -e SANDBOX_KEY=${key} -e SANDBOX_IMAGE=${box} -e SANDBOX_RUNTIME=runc ${name}`.quiet();
    const port = (await $`docker port ${name} 8080`.text()).trim().split(":").at(-1);
    const url = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 60 && !(await fetch(`${url}/health`).catch(() => undefined))?.ok; i++) await Bun.sleep(250);
    const tests = await $`bun test docker.test --timeout 90000`.cwd(join(folder, "../..")).env({ ...process.env, BOX_URL: url, BOX_KEY: key, BOX_IMAGE: box, BOX_BROWSER: "yes", BOX_DESK: "yes" }).quiet().nothrow();
    if (tests.exitCode === 0) console.log(`✔ ${id} sandbox`);
    else console.error(`${tests.stderr.toString()}${await $`docker logs ${name}`.nothrow().text()}✖ ${id} sandbox`);
    failed ||= tests.exitCode !== 0;
  } catch (error) {
    console.error(error, `✖ ${id} sandbox`);
    failed = true;
  } finally {
    await $`docker rm --force ${name}`.quiet().nothrow();
    await $`docker image rm ${name} ${box}`.quiet().nothrow();
  }
}
if (failed) process.exit(1);
