// bun state.ts <project.tar> <task>…: what a stopped builder has made so far. It passes the check or not, and the hidden
// tests. No model is asked. "untouched" is the project as it was.
import { connect } from "../../templates/8-agent-service/src/client.ts";
import { changesIn, fill, run, type Change } from "../../templates/8-agent-service/src/features/sandbox/project.server.ts";
import { boxName } from "../../templates/8-agent-service/src/features/sandbox/tools.server.ts";
import { boxOf } from "../../templates/8-agent-service/src/server/sandbox.server.ts";

const [tarFile = "", ...tasks] = process.argv.slice(2);
const tar = await Bun.file(tarFile).bytes();
const client = connect(process.env.AGENT_URL!, process.env.AGENT_KEY!);
const check = "bun run types && bun run lint && bun run formatted && bun test src teams --parallel --timeout 20000";
async function one(task: string) {
  const start = performance.now();
  let changes: Change[] = [];
  if (task !== "untouched") {
    const [builder] = (await client.tasks({ group: `real:1:factory:${task}` })).filter((t) => t.agent === "builder");
    changes = await changesIn(boxOf(boxName(builder!.id), 300));
  }
  const box = boxOf(`state-${task}`, 300);
  await box.remove();
  await fill(box, tar, changes);
  const setup = performance.now();
  await run(box, "bun install --frozen-lockfile", { seconds: 300, open: true });
  const installed = performance.now();
  const { ok, out } = await run(box, check, { seconds: 300 });
  const checked = performance.now();
  let hidden = "";
  if (changes.length) {
    const text = await Bun.file(`${import.meta.dir}/tasks/${task}.hidden.ts`).text();
    const path = /^\/\/ (\S+)/.exec(text)![1]!;
    await box.write([{ path, content: text }]);
    const names = [...text.matchAll(/^test\("([^"]+)"/gm)].map(([, name]) => name!);
    const failed: string[] = [];
    for (const name of names)
      if (!(await run(box, `bun test ./${path} --timeout 20000 -t '${name.replaceAll("'", ".")}'`, { seconds: 120 })).ok) failed.push(name);
    hidden = `hidden ${names.length - failed.length}/${names.length} ${failed.join("; ")}`;
  }
  await box.remove();
  const s = (a: number, b: number) => `${((b - a) / 1000).toFixed(0)}s`;
  console.log(`${task}: ${changes.length} files, install ${s(setup, installed)}, check ${ok ? "passed" : "FAILED"} ${s(installed, checked)}, ${hidden}, all ${s(start, performance.now())}`);
  if (!ok) console.log(out.split("\n").filter((l) => /\(fail\)|SIGKILL|memory|error:| (pass|fail)$/.test(l)).slice(-14).join("\n"));
}
for (let i = 0; i < tasks.length; i += 2) await Promise.all(tasks.slice(i, i + 2).map(one));
